import { useNavigate } from '@tanstack/react-router';
import {
  Copy,
  Download,
  FileCode,
  FolderInput,
  History,
  Image,
  LetterText,
  Play,
  Printer,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import { Fragment, useState } from 'react';
import { toast } from 'sonner';

import { LocalNode, LocalWhiteboardNode } from '@colanode/client/types';
import {
  BoardScene,
  generateId,
  IdType,
  NodeRole,
  hasNodeRole,
} from '@colanode/core';
import { NodeCollaboratorAudit } from '@colanode/ui/components/collaborators/node-collaborator-audit';
import { NodeCollaboratorsDialog } from '@colanode/ui/components/collaborators/node-collaborators-dialog';
import { CopyLinkAction } from '@colanode/ui/components/nodes/node-copy-link-action';
import { NodeDeleteDialog } from '@colanode/ui/components/nodes/node-delete-dialog';
import { NodeMoveDialog } from '@colanode/ui/components/pages/page-move-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@colanode/ui/components/ui/dropdown-menu';
import { WhiteboardHistoryDialog } from '@colanode/ui/components/whiteboards/whiteboard-history';
import { WhiteboardUpdateDialog } from '@colanode/ui/components/whiteboards/whiteboard-update-dialog';
import { useWorkspace } from '@colanode/ui/contexts/workspace';
import { requestBoardAction } from '@colanode/ui/lib/board/actions';

interface WhiteboardSettingsProps {
  whiteboard: LocalWhiteboardNode;
  nodes: LocalNode[];
  role: NodeRole;
}

export const WhiteboardSettings = ({
  whiteboard,
  nodes,
  role,
}: WhiteboardSettingsProps) => {
  const workspace = useWorkspace();
  const navigate = useNavigate({ from: '/workspace/$userId' });
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteModal] = useState(false);
  const [showHistoryDialog, setShowHistoryDialog] = useState(false);
  const [showMoveDialog, setShowMoveDialog] = useState(false);
  const [showCollaboratorsDialog, setShowCollaboratorsDialog] = useState(false);

  const canEdit = hasNodeRole(role, 'editor');
  const canDelete = hasNodeRole(role, 'editor');

  // A copy beside the original, with its elements and variables. Someone
  // else's private elements stay out: they are hidden from this user, and a
  // copy would hand them to whoever the copy is shared with.
  const duplicate = () => {
    const scene: BoardScene = {};
    for (const [id, el] of Object.entries(whiteboard.scene ?? {})) {
      if (!el.privateBy || el.privateBy === workspace.userId) {
        scene[id] = el;
      }
    }
    const copy: LocalWhiteboardNode = {
      id: generateId(IdType.Whiteboard),
      type: 'whiteboard',
      name: `${whiteboard.name} (copy)`,
      avatar: whiteboard.avatar,
      parentId: whiteboard.parentId,
      rootId: whiteboard.rootId,
      scene,
      ...(whiteboard.variables ? { variables: whiteboard.variables } : {}),
      createdAt: new Date().toISOString(),
      createdBy: workspace.userId,
      updatedAt: null,
      updatedBy: null,
      localRevision: '0',
      serverRevision: '0',
    };
    try {
      workspace.collections.nodes.insert(copy);
      toast.success('Board duplicated');
      navigate({ to: '$nodeId', params: { nodeId: copy.id } });
    } catch {
      toast.error('Could not duplicate the board');
    }
  };

  return (
    <Fragment>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Board settings"
            className="flex cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-muted-foreground hover:text-foreground"
          >
            <Settings className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" className="mr-2 w-80">
          <DropdownMenuLabel>{whiteboard.name}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <CopyLinkAction nodeId={whiteboard.id} item={DropdownMenuItem} />
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => {
              if (!canEdit) {
                return;
              }

              setShowUpdateDialog(true);
            }}
            disabled={!canEdit}
          >
            <LetterText className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            disabled={!canEdit}
            onClick={() => {
              if (!canEdit) {
                return;
              }

              setShowUpdateDialog(true);
            }}
          >
            <Image className="size-4" />
            Update icon
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            disabled={!canEdit}
            onClick={() => canEdit && setShowMoveDialog(true)}
          >
            <FolderInput className="size-4" />
            Move to…
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            disabled={!canEdit}
            onClick={() => canEdit && duplicate()}
          >
            <Copy className="size-4" />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => setShowCollaboratorsDialog(true)}
          >
            <Users className="size-4" />
            Collaborators
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => {
              setShowHistoryDialog(true);
            }}
          >
            <History className="size-4" />
            Version history
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="gap-2">
              <Download className="size-4" />
              <span>Export</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem
                className="flex items-center gap-2 cursor-pointer"
                onClick={() => requestBoardAction(whiteboard.id, 'png')}
              >
                <Image className="size-4" />
                PNG image
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex items-center gap-2 cursor-pointer"
                onClick={() => requestBoardAction(whiteboard.id, 'svg')}
              >
                <FileCode className="size-4" />
                SVG image
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => requestBoardAction(whiteboard.id, 'pdf')}
          >
            <Printer className="size-4" />
            Print / PDF
          </DropdownMenuItem>
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => requestBoardAction(whiteboard.id, 'present')}
          >
            <Play className="size-4" />
            Present
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => {
              if (!canDelete) {
                return;
              }

              setShowDeleteModal(true);
            }}
            disabled={!canDelete}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Created by</DropdownMenuLabel>
          <DropdownMenuItem>
            <NodeCollaboratorAudit
              collaboratorId={whiteboard.createdBy}
              date={whiteboard.createdAt}
            />
          </DropdownMenuItem>
          {whiteboard.updatedBy && whiteboard.updatedAt && (
            <Fragment>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Last updated by</DropdownMenuLabel>
              <DropdownMenuItem>
                <NodeCollaboratorAudit
                  collaboratorId={whiteboard.updatedBy}
                  date={whiteboard.updatedAt}
                />
              </DropdownMenuItem>
            </Fragment>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <NodeDeleteDialog
        id={whiteboard.id}
        title="Are you sure you want delete this whiteboard?"
        description="This action cannot be undone. This whiteboard will no longer be accessible by you or others you've shared it with."
        open={showDeleteDialog}
        onOpenChange={setShowDeleteModal}
      />
      <WhiteboardUpdateDialog
        whiteboard={whiteboard}
        role={role}
        open={showUpdateDialog}
        onOpenChange={setShowUpdateDialog}
      />
      <WhiteboardHistoryDialog
        whiteboardId={whiteboard.id}
        name={whiteboard.name}
        canEdit={canEdit}
        open={showHistoryDialog}
        onOpenChange={setShowHistoryDialog}
      />
      {showMoveDialog && (
        <NodeMoveDialog
          node={whiteboard}
          open={showMoveDialog}
          onOpenChange={setShowMoveDialog}
        />
      )}
      <NodeCollaboratorsDialog
        node={whiteboard}
        nodes={nodes}
        role={role}
        open={showCollaboratorsDialog}
        onOpenChange={setShowCollaboratorsDialog}
      />
    </Fragment>
  );
};
