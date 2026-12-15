# Lifeforce

This repository contains a collection of REST apis that are used to power various features of repkam09.com, cron scripts, logging services, server status services, and more.
This api system is expandable with simple 'plugins' that allow me to split out and separate different areas of the api from eachother.

Upgraded to use TypeScript and Koa for better type safety and performance in Nov 2024.

## Running and Debugging

There are systemd service files included as an example, configured for my own personal usage, that allow this to be run continuously.

However, development is easier running as a normal nodejs app through vscode or directly through `npm run build` and `npm run start`.

## Config Files

An example .env file is included in this repository, and is used to store sensitive information.

## Current Plugins and features

- Weather information
- LastFM now playing music
- Media request tracker (audiobooks, ebooks, subtitle fixes, etc.)
- Various other utilities

## Media Requests

The `MediaRequests` plugin (`src/plugins/requests.ts`) tracks requests that Jellyseerr/Seerr cannot model, such as audiobooks, ebooks and subtitle fixes. Records are created by Hennos tool calls or manually. Every endpoint requires the `LIFEFORCE_AUTH_TOKEN` in the `authorization` header, and each new request sends an admin Telegram notification.

| Method   | Path                | Description                                                                                   |
| -------- | ------------------- | --------------------------------------------------------------------------------------------- |
| `GET`    | `/api/requests`     | List requests, newest first. Query: `status` (`open` default, `done`, `rejected`, `all`), `type`, `requesterId` |
| `POST`   | `/api/requests`     | Create a request (returns `201`)                                                              |
| `GET`    | `/api/requests/:id` | Fetch one request                                                                             |
| `PATCH`  | `/api/requests/:id` | Update `status` and/or `details`                                                              |
| `DELETE` | `/api/requests/:id` | Delete a request                                                                              |

Create body:

```json
{
  "type": "audiobook",
  "title": "Project Hail Mary",
  "author": "Andy Weir",
  "details": "optional free text, e.g. subtitle language/episode/problem",
  "sourceUrl": "https://www.audible.com/pd/B08G9PRS1K",
  "externalId": "B08G9PRS1K",
  "requestedBy": "Display Name",
  "requesterId": "telegram chat id or other caller id",
  "source": "hennos"
}
```

`type` is one of `audiobook`, `ebook`, `subtitle` or `other`. `title` and `requestedBy` are required. `source` defaults to `manual`. Responses use `{ "error": false, "data": ... }`, and validation failures return `400` with zod `issues`.

## More information

The live version of this api can be found running at https://api.repkam09.com/
A list of active endpoints can be found here: https://api.repkam09.com/api/about
