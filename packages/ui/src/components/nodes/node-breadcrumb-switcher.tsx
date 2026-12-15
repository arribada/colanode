// ABOUTME: A breadcrumb chevron that opens the pages one level down: between two
// ABOUTME: items it switches to a sibling, after the last item it goes into a sub-page.
import { eq, inArray, useLiveQuery } from '@tanstack/react-db';
import { Check, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { LocalNode } from '@colanode/client/types';
import { Avatar } from '@colanode/ui/components/avatars/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@colanode/ui/components/ui/dropdown-menu';
import { Link } from '@colanode/ui/components/ui/link';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { useMutation } from '@colanode/ui/hooks/use-mutation';
import { getMentionNodeDisplay } from '@colanode/ui/lib/mentions';
import {
  orderSiblings,
  SIDEBAR_NODE_TYPES,
} from '@colanode/ui/lib/sibling-order';
import { cn } from '@colanode/ui/lib/utils';

// What a page tree holds. Records are rows of their database, not pages, and
// a database can hold thousands; channels and chats live in the chat panel.
const MENU_TYPES = ['page', 'database', 'folder', 'whiteboard'];

/** Whether a node's children can be listed in a breadcrumb menu. */
export const hasBreadcrumbChildren = (node: LocalNode): boolean =>
  node.type !== 'database' && node.type !== 'record';

/**
 * The children of a node, in the order the sidebar shows them. The whole
 * sibling group is ordered before filtering: the default keys depend on every
 * sibling (sibling-order.ts), so filtering first puts dragged pages elsewhere.
 */
export const useBreadcrumbChildren = (parentId: string, enabled: boolean) => {
  const workspace = useWorkspace();
  const query = useLiveQuery(
    (q) =>
      enabled
        ? q
            .from({ nodes: workspace.collections.nodes })
            .where(({ nodes }) => eq(nodes.parentId, parentId))
            .where(({ nodes }) => inArray(nodes.type, SIDEBAR_NODE_TYPES))
        : undefined,
    [workspace.userId, parentId, enabled]
  );
  const children = useMemo(
    () =>
      orderSiblings([...((query.data ?? []) as LocalNode[])], new Map()).filter(
        (node) => MENU_TYPES.includes(node.type)
      ),
    [query.data]
  );
  return { children, isLoading: enabled && query.isLoading };
};

const ChildList = ({
  parentId,
  currentId,
  onPick,
}: {
  parentId: string;
  currentId?: string;
  onPick: () => void;
}) => {
  const workspace = useWorkspace();
  const { children, isLoading } = useBreadcrumbChildren(parentId, true);
  const fetchChildren = useMutation();
  const [fetching, setFetching] = useState(true);

  // A client still in its first sync streams the workspace oldest first, and
  // opening a page only fetches that page and its own children, so the
  // siblings of the page on screen can be missing for minutes (a phone pays
  // this on every visit). Ask the server for this parent's children now.
  useEffect(() => {
    fetchChildren.mutate({
      input: { type: 'node.fetch', userId: workspace.userId, nodeId: parentId },
      onSuccess: () => setFetching(false),
      onError: () => setFetching(false),
    });
  }, [parentId, workspace.userId]);

  if (children.length === 0) {
    return (
      <p className="px-2 py-1.5 text-sm text-muted-foreground">
        {isLoading || fetching ? 'Loading…' : 'No sub-pages'}
      </p>
    );
  }

  return (
    <>
      {children.map((child) => {
        const isCurrent = child.id === currentId;
        const { name, avatar } = getMentionNodeDisplay(child);
        return (
          <DropdownMenuItem key={child.id} asChild>
            <Link
              from="/workspace/$userId"
              to="$nodeId"
              params={{ nodeId: child.id }}
              onClick={onPick}
              className={cn(
                'flex min-w-0 cursor-pointer items-center gap-2',
                isCurrent && 'bg-accent/60 font-medium'
              )}
            >
              <Avatar
                id={child.id}
                name={name}
                avatar={avatar}
                className="size-4 shrink-0"
              />
              <span className="min-w-0 flex-1 truncate">{name}</span>
              {isCurrent && <Check className="size-3.5 shrink-0" />}
            </Link>
          </DropdownMenuItem>
        );
      })}
      {fetching && (
        <p className="px-2 py-1 text-xs text-muted-foreground">Loading…</p>
      )}
    </>
  );
};

interface NodeBreadcrumbSwitcherProps {
  // Whose children the menu lists.
  parent: LocalNode;
  // The child already shown to the right of the chevron, marked in the list.
  // Absent for the trailing chevron after the last item.
  currentId?: string;
}

/**
 * A chevron the same width as the plain separator it replaces, so the path
 * folds at the same point on a narrow screen. Its children are only queried
 * while the menu is open: a deep path would otherwise keep one live query per
 * chevron running for nothing.
 */
export const NodeBreadcrumbSwitcher = ({
  parent,
  currentId,
}: NodeBreadcrumbSwitcherProps) => {
  const [open, setOpen] = useState(false);
  const name = getMentionNodeDisplay(parent).name;
  const label = currentId ? `Other pages in ${name}` : `Pages inside ${name}`;

  return (
    <li className="flex shrink-0 items-center">
      <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={label}
            title={label}
            data-testid={
              currentId ? 'breadcrumb-switcher' : 'breadcrumb-switcher-children'
            }
            className="-mx-[3px] flex h-6 w-5 items-center justify-center rounded text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-accent data-[state=open]:text-foreground"
          >
            <ChevronRight
              className={cn(
                'size-3.5 transition-transform duration-150',
                open && 'rotate-90'
              )}
            />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-80 w-64 max-w-[calc(100vw-1rem)]"
        >
          {open && (
            <ChildList
              parentId={parent.id}
              currentId={currentId}
              onPick={() => setOpen(false)}
            />
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
};
