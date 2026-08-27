import fs from "fs";
import path from "path";
import { ApolloServer } from "@apollo/server";
import { koaMiddleware } from "@as-integrations/koa";

import {
  LifeforcePlugin,
  LifeforePluginConfiguration,
} from "../utils/LifeforcePlugin";
import { Logger } from "../utils/logger";
import { resolvers } from "../graphql/resolvers";
import { createContext, GraphQLContext } from "../graphql/context";

const typeDefs = fs.readFileSync(
  path.join(process.cwd(), "src/graphql/schema.graphql"),
  "utf-8",
);

export class GraphQLAPI extends LifeforcePlugin {
  private server: ApolloServer<GraphQLContext>;

  constructor(input: LifeforePluginConfiguration) {
    super(input);
    this.server = new ApolloServer<GraphQLContext>({ typeDefs, resolvers });
  }

  public async init(): Promise<void> {
    await this.server.start();

    this.router.all(
      "/api/graphql",
      koaMiddleware(this.server, {
        context: async ({ ctx }) => createContext(ctx, this.supabase),
      }),
    );

    Logger.info("GraphQL API initialized");
  }
}
