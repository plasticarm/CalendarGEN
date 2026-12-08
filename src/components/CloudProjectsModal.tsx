import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { CloudProjectSummary } from '../firebase/projectService';
import { CalendarProject } from '../types/calendar';
import { Cloud, Copy, FolderOpen, LogIn, LogOut, Plus, Trash2, X } from 'lucide-react';

interface CloudProjectsModalProps {
  user: User | null;
  currentProject: CalendarProject;
  cloudProjects: CloudProjectSummary[];
  loading: boolean;
  syncing: boolean;
  syncError: string | null;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveNow: () => Promise<void>;
  onOpenProject: (projectId: string) => Promise<void>;
  onCreateNewProject: (title: string, year: number) => void;
  onDuplicateForYear: (targetYear: number) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export const CloudProjectsModal: React.FC<CloudProjectsModalProps> = ({
  user,
  currentProject,
  cloudProjects,
  loading,
  syncing,
  syncError,
  onClose,
  onSignIn,
  onSignOut,
  onSaveNow,
  onOpenProject,
  onCreateNewProject,
  onDuplicateForYear,
  onDeleteProject,
}) => {
  const [newTitle, setNewTitle] = useState(`${currentProject.year + 1} Studio Calendar`);
  const [newYear, setNewYear] = useState(currentProject.year + 1);
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-ui-surface border border-ui-border-strong rounded-lg max-w-xl w-full shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-6 py-4 border-b border-ui-border flex items-center justify-between">
          <div>
            <h2 className="font-studio-display text-lg font-semibold text-ui-text">
              Cloud Projects & Sync
            </h2>
            <p className="text-xs text-ui-muted mt-0.5">
              Sync calendar layouts across devices or roll designs forward to any future year
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-ui-muted hover:text-ui-text rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto studio-scroll space-y-6">
          {/* Quick Actions: Roll Project Forward / New Project */}
          <section className="p-4 bg-ui-subtle border border-ui-border rounded space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ui-text">Create or Clone Project</span>
              <span className="text-[11px] text-ui-muted">Preserves artwork & typography</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={100}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Project name..."
                className="flex-1 px-3 py-1.5 text-xs text-ui-text bg-ui-input border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
              />
              <input
                type="number"
                min={1900}
                max={2200}
                value={newYear}
                onChange={(e) =>
                  setNewYear(Math.max(1900, Math.min(2200, Number(e.target.value) || 2027)))
                }
                className="w-24 px-2.5 py-1.5 text-xs font-studio-mono text-ui-text bg-ui-input border border-ui-border-strong rounded focus:outline-none focus:border-ui-accent"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDuplicateForYear(newYear);
                  onClose();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-ui-text bg-ui-surface border border-ui-border-strong rounded hover:bg-ui-hover transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-ui-accent" />
                <span>Duplicate Current for {newYear}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCreateNewProject(newTitle.trim() || `${newYear} Calendar`, newYear);
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Blank Project</span>
              </button>
            </div>
          </section>

          {/* Cloud Account & Synced Library */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ui-text">Cloud Library</h3>
              {user ? (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ui-muted">{user.email}</span>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="flex items-center gap-1 text-xs text-ui-muted hover:text-ui-text"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : null}
            </div>

            {syncError && (
              <div className="p-3 rounded bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#DC2626]">
                {syncError}
              </div>
            )}

            {!user ? (
              <div className="p-6 text-center border border-ui-border rounded bg-ui-subtle space-y-3">
                <Cloud className="w-7 h-7 text-ui-accent mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-ui-text">
                    Sign in to Sync Across Devices
                  </p>
                  <p className="text-xs text-ui-muted max-w-sm mx-auto leading-relaxed">
                    Save your spiral and single-sheet calendar projects securely to the cloud so you can continue editing on any computer or tablet.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Continue with Google</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-ui-muted">
                    {cloudProjects.length} synced project{cloudProjects.length === 1 ? '' : 's'}
                  </span>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={onSaveNow}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ui-accent-fg bg-ui-accent rounded hover:bg-ui-accent-hover disabled:opacity-60"
                  >
                    <Cloud className="w-3.5 h-3.5" />
                    <span>{syncing ? 'Syncing...' : 'Sync Active Project Now'}</span>
                  </button>
                </div>

                {loading ? (
                  <div className="space-y-2">
                    {[1, 2, 3].map((k) => (
                      <div key={k} className="h-14 rounded bg-ui-hover animate-pulse" />
                    ))}
                  </div>
                ) : cloudProjects.length === 0 ? (
                  <div className="p-5 text-center border border-dashed border-ui-border-strong rounded text-xs text-ui-muted">
                    No cloud projects saved yet. Click &ldquo;Sync Active Project Now&rdquo; above to store your current design.
                  </div>
                ) : (
                  <div className="divide-y divide-ui-border border border-ui-border rounded overflow-hidden">
                    {cloudProjects.map((proj) => {
                      const isCurrent = proj.id === currentProject.id;
                      const isBusy = busyId === proj.id;
                      return (
                        <div
                          key={proj.id}
                          className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                            isCurrent ? 'bg-ui-accent/10' : 'bg-ui-surface'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-ui-text truncate">
                                {proj.title}
                              </span>
                              {isCurrent && (
                                <span className="text-[11px] font-medium text-ui-accent">
                                  · Open
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-ui-muted mt-0.5 font-studio-mono">
                              {proj.year} · {proj.format} · {proj.paperSize} · Updated{' '}
                              {new Date(proj.updatedAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {!isCurrent && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setBusyId(proj.id);
                                  await onOpenProject(proj.id);
                                  setBusyId(null);
                                  onClose();
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ui-text border border-ui-border-strong rounded hover:bg-ui-hover"
                              >
                                <FolderOpen className="w-3.5 h-3.5" />
                                <span>{isBusy ? 'Opening...' : 'Open'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={async () => {
                                setBusyId(proj.id);
                                await onDeleteProject(proj.id);
                                setBusyId(null);
                              }}
                              title="Delete from cloud"
                              className="p-1.5 text-ui-muted hover:text-[#DC2626] rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
