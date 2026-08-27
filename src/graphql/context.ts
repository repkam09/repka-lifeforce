import { Context } from "koa";
import { SupabaseClient, User } from "@supabase/supabase-js";

import { validateAuth } from "../utils/validation";

export type GraphQLContext = {
  supabase: SupabaseClient;
  currentUser: User | null;
};

export async function createContext(
  ctx: Context,
  supabase: SupabaseClient,
): Promise<GraphQLContext> {
  const auth = await validateAuth(supabase, ctx);
  if (!auth) {
    return { supabase, currentUser: null };
  }

  return { supabase, currentUser: auth.user };
}
