import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  schema: "src/graphql/schema.graphql",
  generates: {
    "src/graphql/generated/types.ts": {
      plugins: ["typescript", "typescript-resolvers"],
      config: {
        contextType: "../context#GraphQLContext",
        mappers: {
          User: "@supabase/supabase-js#User as SupabaseUser",
          Session: "@supabase/supabase-js#Session as SupabaseSession",
        },
        useIndexSignature: true,
      },
    },
  },
};

export default config;
