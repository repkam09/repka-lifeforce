import { Context, Next } from "koa";
import { z } from "zod";
import type { MediaRequest } from "@prisma/client";
import {
  LifeforcePlugin,
  LifeforePluginConfiguration,
} from "../utils/LifeforcePlugin";
import { Logger } from "../utils/logger";
import { sendAdminNotification } from "../utils/notification";

/**
 * Lightweight tracker for media requests that Jellyseerr/Seerr cannot model
 * (audiobooks, ebooks, subtitle fixes, anything else). Records are created by
 * Hennos tool calls or manually, and reviewed/cleared from a small internal SPA.
 *
 * All endpoints require the static LIFEFORCE_AUTH_TOKEN.
 */

export const MEDIA_REQUEST_TYPES = [
  "audiobook",
  "ebook",
  "subtitle",
  "other",
] as const;

export const MEDIA_REQUEST_STATUSES = ["open", "done", "rejected"] as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const CreateMediaRequestSchema = z.object({
  type: z.enum(MEDIA_REQUEST_TYPES),
  title: z.string().trim().min(1).max(500),
  author: optionalText(500),
  details: optionalText(4000),
  sourceUrl: optionalText(2000).pipe(z.url({ protocol: /^https?$/ }).optional()),
  externalId: optionalText(200),
  requestedBy: z.string().trim().min(1).max(200),
  requesterId: optionalText(200),
  source: z.string().trim().min(1).max(50).default("manual"),
});

const UpdateMediaRequestSchema = z
  .object({
    status: z.enum(MEDIA_REQUEST_STATUSES).optional(),
    details: z.string().trim().max(4000).nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided",
  });

const ListMediaRequestsQuerySchema = z.object({
  status: z.enum([...MEDIA_REQUEST_STATUSES, "all"]).default("open"),
  type: z.enum(MEDIA_REQUEST_TYPES).optional(),
  requesterId: z.string().trim().min(1).max(200).optional(),
});

export class MediaRequests extends LifeforcePlugin {
  public async init(): Promise<void> {
    Logger.info("MediaRequests initialized");
  }

  constructor(input: LifeforePluginConfiguration) {
    super(input);
    this.addHandlers([
      {
        path: "/api/requests",
        type: "GET",
        auth: true,
        handler: this.handleList.bind(this),
      },
      {
        path: "/api/requests",
        type: "POST",
        auth: true,
        handler: this.handleCreate.bind(this),
      },
      {
        path: "/api/requests/:id",
        type: "GET",
        auth: true,
        handler: this.handleGet.bind(this),
      },
      {
        path: "/api/requests/:id",
        type: "PATCH",
        auth: true,
        handler: this.handleUpdate.bind(this),
      },
      {
        path: "/api/requests/:id",
        type: "DELETE",
        auth: true,
        handler: this.handleDelete.bind(this),
      },
    ]);
  }

  private async handleList(ctx: Context, next: Next) {
    const query = ListMediaRequestsQuerySchema.safeParse(ctx.query);
    if (!query.success) {
      return badRequest(ctx, next, query.error);
    }

    const { status, type, requesterId } = query.data;
    const records = await this.prisma.mediaRequest.findMany({
      where: {
        status: status === "all" ? undefined : status,
        type,
        requesterId,
      },
      orderBy: { createdAt: "desc" },
    });

    return success(ctx, next, records);
  }

  private async handleGet(ctx: Context, next: Next) {
    const record = await this.prisma.mediaRequest.findUnique({
      where: { id: ctx.params.id },
    });

    if (!record) {
      return notFound(ctx, next);
    }

    return success(ctx, next, record);
  }

  private async handleCreate(ctx: Context, next: Next) {
    const body = CreateMediaRequestSchema.safeParse(ctx.request.body ?? {});
    if (!body.success) {
      return badRequest(ctx, next, body.error);
    }

    const record = await this.prisma.mediaRequest.create({ data: body.data });
    Logger.info(
      `MediaRequest created: ${record.id} (${record.type}) "${record.title}" by ${record.requestedBy} via ${record.source}`,
    );

    void sendAdminNotification(formatNotification(record)).catch(
      (err: Error) =>
        Logger.error(`MediaRequest notification failed: ${err.message}`),
    );

    ctx.status = 201;
    ctx.body = { error: false, data: record };
    return next();
  }

  private async handleUpdate(ctx: Context, next: Next) {
    const body = UpdateMediaRequestSchema.safeParse(ctx.request.body ?? {});
    if (!body.success) {
      return badRequest(ctx, next, body.error);
    }

    const { count } = await this.prisma.mediaRequest.updateMany({
      where: { id: ctx.params.id },
      data: body.data,
    });

    if (count === 0) {
      return notFound(ctx, next);
    }

    const record = await this.prisma.mediaRequest.findUnique({
      where: { id: ctx.params.id },
    });
    Logger.info(`MediaRequest updated: ${ctx.params.id}`);
    return success(ctx, next, record);
  }

  private async handleDelete(ctx: Context, next: Next) {
    const { count } = await this.prisma.mediaRequest.deleteMany({
      where: { id: ctx.params.id },
    });

    if (count === 0) {
      return notFound(ctx, next);
    }

    Logger.info(`MediaRequest deleted: ${ctx.params.id}`);
    return success(ctx, next, { id: ctx.params.id });
  }
}

function success(ctx: Context, next: Next, data: unknown) {
  ctx.status = 200;
  ctx.body = { error: false, data };
  return next();
}

function notFound(ctx: Context, next: Next) {
  ctx.status = 404;
  ctx.body = { error: "Not Found" };
  return next();
}

function badRequest(ctx: Context, next: Next, error: z.ZodError) {
  Logger.warn(`MediaRequest bad request: ${ctx.method} ${ctx.url}`);
  ctx.status = 400;
  ctx.body = { error: "Bad Request", issues: z.flattenError(error) };
  return next();
}

// Telegram legacy Markdown: escape the characters it treats as formatting.
function escapeMarkdown(value: string): string {
  return value.replace(/([_*`[])/g, "\\$1");
}

function formatNotification(record: MediaRequest): string {
  const lines = [
    `New ${record.type} request`,
    "",
    `Title: ${record.title}`,
    record.author ? `Author: ${record.author}` : undefined,
    record.details ? `Details: ${record.details}` : undefined,
    record.sourceUrl ? `Link: ${record.sourceUrl}` : undefined,
    `Requested by: ${record.requestedBy} (${record.source})`,
  ].filter((line): line is string => line !== undefined);

  return lines.map(escapeMarkdown).join("\n");
}
