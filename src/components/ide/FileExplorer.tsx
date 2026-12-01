"use client";

import React, { useState } from "react";
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileCode2,
  FileJson,
  FileText,
} from "lucide-react";
import { FileNode } from "@/types/agent";

interface FileExplorerProps {
  files: FileNode[];
  selectedPath: string;
  aiEditingPath: string | null;
  onSelectFile: (path: string) => void;
}

function getFileIcon(name: string) {
  if (name.endsWith(".json")) {
    return <FileJson className="h-3.5 w-3.5 text-amber-400 shrink-0" />;
  }
  if (name.endsWith(".md")) {
    return <FileText className="h-3.5 w-3.5 text-zinc-400 shrink-0" />;
  }
  if (name.endsWith(".css")) {
    return <FileCode2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />;
  }
  return <FileCode2 className="h-3.5 w-3.5 text-purple-400 shrink-0" />;
}

function TreeNode({
  node,
  depth,
  selectedPath,
  aiEditingPath,
  onSelectFile,
}: {
  node: FileNode;
  depth: number;
  selectedPath: string;
  aiEditingPath: string | null;
  onSelectFile: (path: string) => void;
}) {
  const [open, setOpen] = useState(node.isOpen ?? true);

  if (node.type === "folder") {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          style={{ paddingLeft: `${depth * 12 + 10}px` }}
          className="w-full flex items-center gap-1.5 py-1.5 pr-2 text-xs text-zinc-300 hover:bg-zinc-800/60 transition text-left cursor-pointer"
        >
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          )}
          {open ? (
            <FolderOpen className="h-3.5 w-3.5 text-purple-400 shrink-0" />
          ) : (
            <Folder className="h-3.5 w-3.5 text-purple-400 shrink-0" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {open && node.children && (
          <div>
            {node.children.map((child) => (
              <TreeNode
                key={child.id}
                node={child}
                depth={depth + 1}
                selectedPath={selectedPath}
                aiEditingPath={aiEditingPath}
                onSelectFile={onSelectFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selectedPath === node.path;
  const isAiEditing = aiEditingPath === node.path;

  return (
    <button
      type="button"
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 12 + 24}px` }}
      className={`w-full flex items-center justify-between gap-2 py-1.5 pr-3 text-xs transition text-left cursor-pointer ${
        isSelected
          ? "bg-purple-600/20 text-white border-r-2 border-cyan-400"
          : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40"
      }`}
    >
      <span className="flex items-center gap-2 truncate">
        {getFileIcon(node.name)}
        <span className="truncate">{node.name}</span>
      </span>
      {isAiEditing && (
        <span
          title="AI is currently editing this file"
          className="h-2 w-2 rounded-full bg-cyan-400 animate-ping shrink-0"
        />
      )}
    </button>
  );
}

export function FileExplorer({
  files,
  selectedPath,
  aiEditingPath,
  onSelectFile,
}: FileExplorerProps) {
  return (
    <aside className="h-full flex flex-col bg-[#0b0c12] border-r border-zinc-800/90 select-none">
      <div className="px-3 py-2.5 border-b border-zinc-800/80 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
          Explorer
        </span>
        <span className="text-[10px] text-zinc-600 font-mono">workspace</span>
      </div>
      <div className="flex-1 overflow-y-auto py-1.5">
        {files.map((node) => (
          <TreeNode
            key={node.id}
            node={node}
            depth={0}
            selectedPath={selectedPath}
            aiEditingPath={aiEditingPath}
            onSelectFile={onSelectFile}
          />
        ))}
      </div>
    </aside>
  );
}
