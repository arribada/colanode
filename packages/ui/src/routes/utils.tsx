import { collections } from '@colanode/ui/collections';
import { buildMetadataKey } from '@colanode/ui/collections/metadata';
import { waitUntil } from '@colanode/ui/lib/wait-until';

export const getDefaultWorkspaceUserId = () => {
  const workspaceUserIds = collections.workspaces.map(
    (workspace) => workspace.userId
  );

  const metadataKey = buildMetadataKey('app', 'workspace');
  const metadataValue = collections.metadata.get(metadataKey)?.value;
  if (metadataValue) {
    const lastUsedWorkspaceId = JSON.parse(metadataValue) as string;
    if (workspaceUserIds.includes(lastUsedWorkspaceId)) {
      return lastUsedWorkspaceId;
    }
  }

  return workspaceUserIds[0];
};

export const getWorkspaceUserId = (workspaceId: string) => {
  for (const [userId, workspace] of collections.workspaces.entries()) {
    if (workspace.workspaceId === workspaceId) {
      return userId;
    }
  }

  return undefined;
};

export const getAccountWorkspaceUserId = (accountId: string) => {
  const allWorkspaces = collections.workspaces.values();
  const workspaceUserIds = Array.from(allWorkspaces)
    .filter((workspace) => workspace.accountId === accountId)
    .map((workspace) => workspace.userId);

  const metadataKey = buildMetadataKey(accountId, 'workspace');
  const metadataValue = collections.metadata.get(metadataKey)?.value;
  if (metadataValue) {
    const lastUsedWorkspaceId = JSON.parse(metadataValue) as string;
    if (workspaceUserIds.includes(lastUsedWorkspaceId)) {
      return lastUsedWorkspaceId;
    }
  }

  return workspaceUserIds[0];
};

// Resolves once the page knows the workspace of this user, or after a few
// seconds if it never does. A sign-in answers with the workspace it opened,
// while the workspace itself reaches the page as an event on another channel:
// the two can arrive in either order. Navigating on the answer alone, the
// address was built before the workspace was known and read "/unknown", which
// a reload then answered with "Workspace not found".
export const whenWorkspaceKnown = (userId: string): Promise<boolean> => {
  return waitUntil(() => collections.workspaces.get(userId) !== undefined);
};
