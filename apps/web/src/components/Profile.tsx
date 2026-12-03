import { useRef, useState, type ChangeEvent } from 'react';
import { checkAvatar } from '../lib/avatar.ts';
import { messageOf } from '../lib/api.ts';
import type { User } from '../lib/types.ts';
import { useWorkspace } from '../workspace.tsx';
import { Avatar, Dialog, ErrorBlock, RoleBadge } from './ui.tsx';

const read = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(new Error('The file could not be read.'));
  reader.readAsDataURL(file);
});

export function ProfileChip() {
  const { me } = useWorkspace();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="profile-chip" aria-label="Profile" onClick={() => setOpen(true)}>
        <Avatar size="sm" user={me} />
        <span className="caption">{me.displayName}</span>
      </button>
      {open && <Profile onClose={() => setOpen(false)} />}
    </>
  );
}

function Profile({ onClose }: { onClose(): void }) {
  const { api, me, online, updateMe } = useWorkspace();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  async function save(avatarUrl: string | null) {
    setBusy(true);
    setFailure('');
    try {
      const result = avatarUrl === null
        ? await api<{ user: User }>('DELETE', '/api/me/avatar')
        : await api<{ user: User }>('PUT', '/api/me/avatar', { avatarUrl });
      updateMe({ avatarUrl: result.user.avatarUrl });
    } catch (error) {
      setFailure(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = checkAvatar(file);
    if (problem) return setFailure(problem);
    try {
      await save(await read(file));
    } catch (error) {
      setFailure(messageOf(error));
    }
  }

  return (
    <Dialog title="Profile" onClose={onClose} narrow>
      <div className="profile-body">
        <Avatar size="lg" user={me} />
        <div className="stack">
          <strong>{me.displayName}</strong>
          <span className="caption muted">@{me.username}</span>
          <RoleBadge user={me} />
        </div>
      </div>
      {failure && <ErrorBlock message={failure} />}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Profile picture file" tabIndex={-1} onChange={(e) => void pick(e)} />
      <p className="caption muted">PNG, JPEG or WebP, up to 1 MB. Without a picture your initials are shown.</p>
      <div className="row">
        <button type="button" className="primary" disabled={!online || busy} onClick={() => input.current?.click()}>
          {me.avatarUrl ? 'Change picture' : 'Upload picture'}
        </button>
        {me.avatarUrl && <button type="button" disabled={!online || busy} onClick={() => void save(null)}>Remove picture</button>}
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
