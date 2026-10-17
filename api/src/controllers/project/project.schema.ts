import { z } from 'zod'

import { auditUserSchema, timestampSchema as timestamp } from '../../utils/schema'

export const projectRoleSchema = z.enum(['OWNER', 'USER'])

export const projectIdSchema = z.object({ id: z.uuid() })

export const projectNameSchema = z.string().trim().min(1, 'Enter a project name.').max(120)

export const projectMemberInputSchema = z.object({
  role: projectRoleSchema,
  userId: z.string().trim().min(1).max(128)
})

export const projectMembersSchema = z
  .array(projectMemberInputSchema)
  .min(1)
  .max(100)
  .refine((values) => values.some((value) => value.role === 'OWNER'), 'A project needs at least one owner.')
  .refine(
    (values) => new Set(values.map((value) => value.userId)).size === values.length,
    'A user can only be added once.'
  )

export const createProjectSchema = z.object({
  members: projectMembersSchema.optional(),
  name: projectNameSchema
})

export const updateProjectSchema = projectIdSchema.extend({
  active: z.boolean(),
  members: projectMembersSchema.optional(),
  name: projectNameSchema
})

export const memberOptionsSchema = z.object({ projectId: z.uuid().optional() })

export const projectListSchema = z.array(
  z.object({
    active: z.boolean(),
    canManage: z.boolean(),
    createdAt: timestamp,
    id: z.string(),
    members: z.array(projectMemberInputSchema.extend({ email: z.string(), name: z.string() })),
    name: z.string(),
    updatedAt: timestamp
  })
)

export const projectDetailsSchema = z.object({
  members: z.array(
    projectMemberInputSchema.extend({
      createdAt: timestamp,
      email: z.string(),
      id: z.string(),
      invitedBy: auditUserSchema,
      invitedById: z.string().nullable(),
      joinedAt: timestamp,
      name: z.string(),
      projectId: z.string(),
      updatedAt: timestamp
    })
  ),
  project: z.object({
    active: z.boolean(),
    createdAt: timestamp,
    createdBy: auditUserSchema,
    createdById: z.string(),
    deletedAt: timestamp.nullable(),
    deletedBy: auditUserSchema,
    deletedById: z.string().nullable(),
    id: z.string(),
    name: z.string(),
    updatedAt: timestamp,
    updatedBy: auditUserSchema,
    updatedById: z.string().nullable()
  })
})

export const memberOptionsOutputSchema = z.array(
  z.object({ email: z.string(), firstName: z.string(), id: z.string(), lastName: z.string() })
)

export type ProjectMembersInput = z.infer<typeof projectMembersSchema>
