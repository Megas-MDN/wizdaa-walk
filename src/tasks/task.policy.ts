import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth-user.js';
import type { TaskDto, UpdateTaskDto } from './task.dto.js';

type TaskPeople = Pick<TaskDto, 'assigneeId' | 'createdById'>;
type Changes = Pick<UpdateTaskDto, 'assigneeId'>;

/** Rules for members. Admins may do anything within their organization. */
@Policy()
export class TaskPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null) {
    if (user?.role === 'ADMIN') return true;
  }

  create(user: AuthUser, assigneeId: string | null | undefined): boolean {
    return assigneeId == null || assigneeId === user.id;
  }

  update(user: AuthUser, task: TaskPeople, changes: Changes): boolean {
    // Any member may claim. Whether the task is still free is decided by the
    // write (see requiredState), and answers 409 rather than 403.
    if (isClaim(user, task, changes)) return true;

    const isAssignee = task.assigneeId === user.id;
    const mayEdit = isAssignee || task.createdById === user.id;
    const keepsAssignee =
      changes.assigneeId === undefined ||
      changes.assigneeId === task.assigneeId;
    const drops = isAssignee && changes.assigneeId === null;
    return mayEdit && (keepsAssignee || drops);
  }

  delete(user: AuthUser, task: TaskPeople): boolean {
    return task.createdById === user.id;
  }
}

/** The caller assigns themselves to a task that isn't theirs yet. */
export function isClaim(
  user: AuthUser,
  task: TaskPeople,
  changes: Changes,
): boolean {
  return changes.assigneeId === user.id && task.assigneeId !== user.id;
}

/**
 * What must still be true of the row when an update allowed by the policy is
 * written. Only the assignee can change after the read: the creator can't.
 */
export function requiredState(
  user: AuthUser,
  task: TaskPeople,
  changes: Changes,
): { assigneeId?: string | null } {
  if (user.role === 'ADMIN') return {};
  if (isClaim(user, task, changes)) return { assigneeId: null };

  const reliesOnAssignee =
    changes.assigneeId !== undefined || task.createdById !== user.id;
  return reliesOnAssignee ? { assigneeId: task.assigneeId } : {};
}
