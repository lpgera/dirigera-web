import { createHash, timingSafeEqual } from 'node:crypto'
import { gql } from 'graphql-tag'
import type { Resolvers } from '../resolvers.gen.ts'
import tsEnv from '@lpgera/ts-env'
import { sign } from '../../jwt.ts'
import { GraphQLError } from 'graphql'

const PASSWORD = tsEnv.stringOrThrow('PASSWORD')
const PASSWORD_DIGEST = createHash('sha256').update(PASSWORD).digest()

export const typeDefs = gql`
  extend type Mutation {
    login(password: String!): String
  }
`

export const resolvers: Resolvers = {
  Mutation: {
    login: (_, { password }, context) => {
      context.loginAttempts = (context.loginAttempts ?? 0) + 1

      if (context.loginAttempts > 1) {
        throw new GraphQLError('Only one login attempt per request allowed.', {
          extensions: {
            code: 'UNAUTHENTICATED',
            http: { status: 401 },
          },
        })
      }

      const digest = createHash('sha256').update(password).digest()

      if (!timingSafeEqual(digest, PASSWORD_DIGEST)) {
        throw new GraphQLError('Invalid credentials.', {
          extensions: {
            code: 'UNAUTHENTICATED',
            http: { status: 401 },
          },
        })
      }

      return sign()
    },
  },
}
