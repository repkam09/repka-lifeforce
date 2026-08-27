import { Resolvers } from "../generated/types";
import {
  loginResolver,
  meResolver,
  sessionResolvers,
  signupResolver,
  userResolvers,
} from "./user";

export const resolvers: Resolvers = {
  Query: {
    me: meResolver,
  },
  Mutation: {
    signup: signupResolver,
    login: loginResolver,
  },
  User: userResolvers,
  Session: sessionResolvers,
};
