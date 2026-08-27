import { GraphQLError } from "graphql";

import {
  MutationResolvers,
  QueryResolvers,
  SessionResolvers,
  UserResolvers,
} from "../generated/types";

export const meResolver: QueryResolvers["me"] = (_parent, _args, context) => {
  return context.currentUser;
};

export const signupResolver: MutationResolvers["signup"] = async (
  _parent,
  { email, password },
  { supabase },
) => {
  const { data, error } = await supabase.auth.signUp({ email, password });

  if (error) {
    throw new GraphQLError(error.message, {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }

  // Supabase withholds the session until the address is confirmed
  // when the project requires email confirmation.
  return data.session;
};

export const loginResolver: MutationResolvers["login"] = async (
  _parent,
  { email, password },
  { supabase },
) => {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.session) {
    throw new GraphQLError("Invalid email or password", {
      extensions: { code: "UNAUTHENTICATED" },
    });
  }

  return data.session;
};

export const userResolvers: UserResolvers = {
  createdAt: (user) => user.created_at,
  emailConfirmedAt: (user) => user.email_confirmed_at ?? null,
};

export const sessionResolvers: SessionResolvers = {
  accessToken: (session) => session.access_token,
  refreshToken: (session) => session.refresh_token,
  expiresAt: (session) => session.expires_at ?? null,
};
