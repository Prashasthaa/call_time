import React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Clock3,
  Clapperboard,
  Copy,
  Film,
  Mail,
  MessageCircle,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  createId,
  createShareUrl,
  formatDate,
  formatCallSheetText,
  formatTime,
  loadSheet,
  readSharedSheet,
  sortCast,
  sortScenes,
  STORAGE_KEY,
  validateCast,
  validateScene,
} from './utils.js';

function App() {
  const [sheet, setSheet] = useState(loadSheet);
  const [view, setView] = useState('editor');
  const [sharedSheet, setSharedSheet] = useState(null);
  const [sharedStatus, setSharedStatus] = useState(window.location.hash ? 'loading' : 'idle');
  const [toast, setToast] = useState('');
  const [shareData, setShareData] = useState(null);
  const sharedLoadRef = useRef(0);

  useEffect(() => {
    if (window.location.hash || sharedSheet) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sheet));
    } catch {
      setToast('Could not save changes in this browser.');
    }
  }, [sheet, sharedSheet]);

  useEffect(() => {
    async function onHashChange() {
      const requestId = ++sharedLoadRef.current;
      const hash = window.location.hash;
      if (!hash) {
        setSharedSheet(null);
        setSharedStatus('idle');
        return;
      }

      setSharedStatus('loading');
      try {
        const result = await readSharedSheet(hash);
        if (requestId !== sharedLoadRef.current) return;
        setSharedSheet(result);
        setSharedStatus(result ? 'ready' : 'invalid');
      } catch {
        if (requestId !== sharedLoadRef.current) return;
        setSharedSheet(null);
        setSharedStatus('invalid');
      }
    }

    window.addEventListener('hashchange', onHashChange);
    onHashChange();
    return () => {
      sharedLoadRef.current += 1;
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const displayedSheet = sharedSheet || sheet;

  function updateDetails(field, value) {
    setSheet((current) => ({ ...current, [field]: value }));
  }

  function saveEntry(type, entry) {
    const key = type === 'scene' ? 'scenes' : 'cast';
    setSheet((current) => {
      const exists = current[key].some((item) => item.id === entry.id);
      return {
        ...current,
        [key]: exists
          ? current[key].map((item) => item.id === entry.id ? entry : item)
          : [...current[key], { ...entry, id: entry.id || createId() }],
      };
    });
  }

  function deleteEntry(type, id) {
    const key = type === 'scene' ? 'scenes' : 'cast';
    setSheet((current) => ({ ...current, [key]: current[key].filter((item) => item.id !== id) }));
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    let copied = false;
    try {
      textarea.select();
      copied = document.execCommand('copy');
    } finally {
      textarea.remove();
    }
    if (!copied) throw new Error('Clipboard access is unavailable in this browser.');
  }

  async function shareSheet(sheetToShare) {
    try {
      const url = await createShareUrl(sheetToShare);
      const date = formatDate(sheetToShare.shootDate) || 'your shoot day';
      const location = sheetToShare.location || 'the location';
      const text = `Call sheet for ${date} at ${location}.`;
      if (navigator.share) {
        await navigator.share({ title: 'Calltime — Film Call Sheet', text, url });
        setShareData(null);
      } else {
        setShareData({
          url,
          title: 'Calltime — Film Call Sheet',
          text,
          message: `${text} Open it here: ${url}`,
        });
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
      if (error?.name === 'NotAllowedError') {
        setToast('Clipboard access was denied. Check your browser permissions.');
      } else {
        setToast(error?.message || 'Could not create a share link.');
      }
    }
  }

  async function copyShareLink(url) {
    try {
      await copyToClipboard(url);
      setShareData(null);
      setToast('Link copied');
    } catch (error) {
      setToast(error?.message || 'Could not copy the share link.');
    }
  }

  async function copySheetText(sheetToCopy) {
    try {
      await copyToClipboard(formatCallSheetText(sheetToCopy));
      setToast('Call sheet text copied.');
    } catch (error) {
      setToast(error?.message || 'Could not copy call sheet text.');
    }
  }

  function leaveSharedView() {
    sharedLoadRef.current += 1;
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    setSheet(loadSheet());
    setSharedSheet(null);
    setSharedStatus('idle');
    setView('editor');
  }

  if (sharedStatus === 'loading') {
    return <div className="shared-loading" role="status">Loading shared call sheet…</div>;
  }

  if (sharedStatus === 'invalid') {
    return <InvalidShare onBack={leaveSharedView} />;
  }

  return (
    <div className={`app-shell ${view === 'preview' || sharedSheet ? 'preview-mode' : ''}`}>
      {!sharedSheet && <header className="topbar no-print">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setView('editor'); }}>
          <span className="brand-mark"><Clapperboard size={19} strokeWidth={2.2} /></span>
          <span>calltime<span className="brand-dot">.</span></span>
        </a>
      </header>}

      <main>
        {!sharedSheet && (
          <nav className="view-switch no-print" aria-label="Main views">
            <button className={view === 'editor' ? 'active' : ''} onClick={() => setView('editor')}>
              <Pencil size={15} /> Edit sheet
            </button>
            <button className={view === 'preview' ? 'active' : ''} onClick={() => setView('preview')}>
              <Film size={15} /> Preview
            </button>
          </nav>
        )}

        {view === 'editor' && !sharedSheet ? (
          <Editor
            sheet={sheet}
            updateDetails={updateDetails}
            saveEntry={saveEntry}
            deleteEntry={deleteEntry}
            onPreview={() => setView('preview')}
          />
        ) : (
          <CallSheetPreview
            sheet={displayedSheet}
            shared={Boolean(sharedSheet)}
            onBack={sharedSheet ? leaveSharedView : () => setView('editor')}
            onShare={() => shareSheet(displayedSheet)}
            shareData={shareData}
            onCloseShare={() => setShareData(null)}
            onCopyShare={() => copyShareLink(shareData.url)}
            onCopyText={() => copySheetText(displayedSheet)}
          />
        )}
      </main>
      {toast && <div className="toast no-print" role="status">{toast}</div>}
    </div>
  );
}

function Editor({ sheet, updateDetails, saveEntry, deleteEntry, onPreview }) {
  return (
    <div className="editor-layout">
      <section className="editor-column">
        <div className="page-heading">
          <div className="eyebrow"><span className="eyebrow-line" /> PRODUCTION DESK</div>
          <h1>Your shoot, in sync.</h1>
          <p>Set the day, line up your scenes, and get everyone on the same call.</p>
        </div>
        <ShootDetails sheet={sheet} onChange={updateDetails} />
        <div className="management-grid">
          <SceneManager scenes={sheet.scenes} onSave={(entry) => saveEntry('scene', entry)} onDelete={(id) => deleteEntry('scene', id)} />
          <CastManager cast={sheet.cast} onSave={(entry) => saveEntry('cast', entry)} onDelete={(id) => deleteEntry('cast', id)} />
        </div>
        <button className="button button-primary mobile-preview-button" onClick={onPreview}>
          See call sheet preview <ChevronLeft size={16} className="arrow-right" />
        </button>
      </section>
      <aside className="editor-aside">
        <div className="aside-note">
          <span className="aside-icon"><Clapperboard size={18} /></span>
          <div><strong>Made for shoot days</strong><p>Your edits save automatically in this browser.</p></div>
        </div>
        <div className="aside-tip">
          <span>QUICK TIP</span>
          <p>Share a link with your crew so everyone has the latest call times.</p>
        </div>
      </aside>
    </div>
  );
}

function ShootDetails({ sheet, onChange }) {
  return (
    <section className="panel details-panel">
      <div className="section-title">
        <span className="section-icon"><CalendarDays size={17} /></span>
        <div><h2>Shoot details</h2><p>The essentials for your day</p></div>
      </div>
      <div className="details-grid">
        <label className="field">
          <span>Shoot date</span>
          <input type="date" value={sheet.shootDate} onChange={(event) => onChange('shootDate', event.target.value)} />
        </label>
        <label className="field">
          <span>General call time</span>
          <div className="input-icon-wrap"><Clock3 size={16} /><input type="time" value={sheet.generalCallTime} onChange={(event) => onChange('generalCallTime', event.target.value)} /></div>
        </label>
        <label className="field full-width">
          <span>Shooting location</span>
          <div className="input-icon-wrap"><MapPin size={16} /><input type="text" value={sheet.location} placeholder="e.g. Studio 4, Downtown" onChange={(event) => onChange('location', event.target.value)} /></div>
        </label>
      </div>
    </section>
  );
}

function SceneManager({ scenes, onSave, onDelete }) {
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const ordered = useMemo(() => sortScenes(scenes), [scenes]);

  function submit(entry) {
    onSave(entry);
    setEditing(null);
  }

  return (
    <section className="panel list-panel">
      <div className="list-heading">
        <div className="section-title">
          <span className="section-icon"><Film size={17} /></span>
          <div><h2>Scene schedule</h2><p>{scenes.length} {scenes.length === 1 ? 'scene' : 'scenes'} on the call sheet</p></div>
        </div>
        {!editing && <button className="button button-small button-accent" onClick={() => setEditing({ type: 'scene', number: '', description: '', time: '' })}><Plus size={15} /> Add scene</button>}
      </div>
      {editing && <SceneForm scene={editing} onSubmit={submit} onCancel={() => setEditing(null)} />}
      {ordered.length ? (
        <div className="entry-list">
          {ordered.map((scene, index) => (
            <article className="entry-row" key={scene.id || `scene-${index}`}>
              <div className="entry-index">{String(index + 1).padStart(2, '0')}</div>
              <div className="entry-content"><strong>Scene {scene.number || '—'}</strong><p>{scene.description || 'No description'}</p></div>
              <span className="time-pill">{formatTime(scene.time) || '—'}</span>
              {deletingId === scene.id ? (
                <InlineDeleteConfirmation
                  label="scene"
                  onCancel={() => setDeletingId(null)}
                  onConfirm={() => { onDelete(scene.id); setDeletingId(null); }}
                />
              ) : (
                <EntryActions
                  onEdit={() => { setDeletingId(null); setEditing({ type: 'scene', ...scene }); }}
                  onDelete={() => setDeletingId(scene.id)}
                />
              )}
            </article>
          ))}
        </div>
      ) : !editing ? <EmptyState icon={<Film size={19} />} text="No scenes yet. Add the first one to build your schedule." /> : null}
    </section>
  );
}

function SceneForm({ scene, onSubmit, onCancel }) {
  const [form, setForm] = useState(scene);
  const [error, setError] = useState('');
  const isEditing = Boolean(scene.id);

  function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateScene(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    onSubmit({ ...form, number: form.number.trim(), description: form.description.trim() });
  }

  return (
    <form className="entry-form" noValidate onSubmit={handleSubmit}>
      <div className="form-grid scene-form-grid">
        <label className="field"><span>Scene number</span><input autoFocus required value={form.number} onChange={(event) => setForm({ ...form, number: event.target.value })} placeholder="e.g. 12A" /></label>
        <label className="field"><span>Shooting time</span><input required type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></label>
        <label className="field full-width"><span>Description</span><input required value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Brief scene description" /></label>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <FormActions isEditing={isEditing} onCancel={onCancel} />
    </form>
  );
}

function CastManager({ cast, onSave, onDelete }) {
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const ordered = useMemo(() => sortCast(cast), [cast]);

  function submit(entry) {
    onSave(entry);
    setEditing(null);
  }

  return (
    <section className="panel list-panel">
      <div className="list-heading">
        <div className="section-title">
          <span className="section-icon"><Users size={17} /></span>
          <div><h2>Cast &amp; talent</h2><p>{cast.length} {cast.length === 1 ? 'person' : 'people'} on the call sheet</p></div>
        </div>
        {!editing && <button className="button button-small button-accent" onClick={() => setEditing({ type: 'cast', name: '', character: '', callTime: '' })}><Plus size={15} /> Add cast</button>}
      </div>
      {editing && <CastForm member={editing} onSubmit={submit} onCancel={() => setEditing(null)} />}
      {ordered.length ? (
        <div className="entry-list">
          {ordered.map((member, index) => (
            <article className="entry-row cast-row" key={member.id || `cast-${index}`}>
              <div className="avatar">{(member.name || '?').trim().charAt(0).toUpperCase()}</div>
              <div className="entry-content"><strong>{member.name || 'Unnamed'}</strong><p>{member.character || 'Character not set'}</p></div>
              <span className="time-pill">{formatTime(member.callTime) || '—'}</span>
              {deletingId === member.id ? (
                <InlineDeleteConfirmation
                  label="cast member"
                  onCancel={() => setDeletingId(null)}
                  onConfirm={() => { onDelete(member.id); setDeletingId(null); }}
                />
              ) : (
                <EntryActions
                  onEdit={() => { setDeletingId(null); setEditing({ type: 'cast', ...member }); }}
                  onDelete={() => setDeletingId(member.id)}
                />
              )}
            </article>
          ))}
        </div>
      ) : !editing ? <EmptyState icon={<Users size={19} />} text="No cast added yet. Keep everyone’s call time in one place." /> : null}
    </section>
  );
}

function CastForm({ member, onSubmit, onCancel }) {
  const [form, setForm] = useState(member);
  const [error, setError] = useState('');
  const isEditing = Boolean(member.id);

  function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateCast(form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    onSubmit({ ...form, name: form.name.trim(), character: form.character.trim() });
  }

  return (
    <form className="entry-form" noValidate onSubmit={handleSubmit}>
      <div className="form-grid cast-form-grid">
        <label className="field"><span>Cast member name</span><input autoFocus required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Full name" /></label>
        <label className="field"><span>Character</span><input required value={form.character} onChange={(event) => setForm({ ...form, character: event.target.value })} placeholder="Character name" /></label>
        <label className="field full-width"><span>Individual call time</span><input required type="time" value={form.callTime} onChange={(event) => setForm({ ...form, callTime: event.target.value })} /></label>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <FormActions isEditing={isEditing} onCancel={onCancel} />
    </form>
  );
}

function FormActions({ isEditing, onCancel }) {
  return (
    <div className="form-actions">
      <button className="button button-primary button-small" type="submit"><Check size={14} /> {isEditing ? 'Save changes' : 'Add to sheet'}</button>
      <button className="button button-quiet button-small" type="button" onClick={onCancel}>Cancel</button>
    </div>
  );
}

function EntryActions({ onEdit, onDelete }) {
  return (
    <div className="entry-actions no-print">
      <button aria-label="Edit" title="Edit" onClick={onEdit}><Pencil size={14} /></button>
      <button aria-label="Delete" title="Delete" onClick={onDelete}><Trash2 size={14} /></button>
    </div>
  );
}

function InlineDeleteConfirmation({ label, onCancel, onConfirm }) {
  return (
    <div className="delete-confirmation" role="group" aria-label={`Confirm deleting ${label}`}>
      <span>Delete?</span>
      <button className="confirm-delete" onClick={onConfirm}>Delete</button>
      <button className="cancel-delete" onClick={onCancel}>Cancel</button>
    </div>
  );
}

function EmptyState({ icon, text }) {
  return <div className="empty-state"><span>{icon}</span><p>{text}</p></div>;
}

function CallSheetPreview({ sheet, shared, onBack, onShare, shareData, onCloseShare, onCopyShare, onCopyText }) {
  const shareControlRef = useRef(null);
  const shareButtonRef = useRef(null);
  const scenes = sortScenes(sheet.scenes);
  const cast = sortCast(sheet.cast);
  const date = formatDate(sheet.shootDate);
  const hasDetails = sheet.shootDate || sheet.location || sheet.generalCallTime;

  useEffect(() => {
    if (!shareData) return undefined;
    function handlePointerDown(event) {
      if (!shareControlRef.current?.contains(event.target)) onCloseShare();
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCloseShare();
        shareButtonRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shareData, onCloseShare]);

  const whatsappUrl = shareData
    ? `https://wa.me/?text=${encodeURIComponent(shareData.message)}`
    : '';
  const telegramUrl = shareData
    ? `https://t.me/share/url?url=${encodeURIComponent(shareData.url)}&text=${encodeURIComponent(shareData.text)}`
    : '';
  const emailUrl = shareData
    ? `mailto:?subject=${encodeURIComponent(shareData.title)}&body=${encodeURIComponent(shareData.message)}`
    : '';

  return (
    <div className="preview-page">
      <div className="preview-toolbar no-print">
        {!shared && <button className="back-link" onClick={onBack}><ChevronLeft size={17} /> Back to editor</button>}
        <div className="preview-toolbar-right">
          {!shared && <span className="preview-label"><span className="live-dot" /> LIVE PREVIEW</span>}
          <div className="share-control no-print" ref={shareControlRef}>
            <button
              className="button button-outline button-small"
              onClick={onShare}
              ref={shareButtonRef}
              aria-haspopup="dialog"
              aria-expanded={Boolean(shareData)}
              aria-controls="share-popover"
            >
              <Share2 size={15} /> Share
            </button>
            {shareData && (
              <div className="share-popover" id="share-popover" role="dialog" aria-label="Share call sheet">
                <strong>Share call sheet</strong>
                <a href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>
                <a href={telegramUrl} target="_blank" rel="noreferrer"><Send size={16} /> Telegram</a>
                <a href={emailUrl}><Mail size={16} /> Email</a>
                <button onClick={onCopyShare}><Copy size={16} /> Copy link</button>
                {shareData.url.length > 2000 && (
                  <p className="share-note">This link is long; some apps may truncate it.</p>
                )}
              </div>
            )}
          </div>
          <button className="button button-outline button-small" onClick={onCopyText}><Copy size={15} /> Copy as text</button>
          <button className="button button-primary button-small" onClick={() => window.print()}><Printer size={15} /> Print</button>
        </div>
      </div>
      <article className="call-sheet">
        <div className="sheet-topline"><span>PRODUCTION / DAILY CALL SHEET</span><span>{sheet.shootDate ? formatDate(sheet.shootDate, { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase() : 'SHOOT DAY'}</span></div>
        <header className="sheet-header">
          <div className="sheet-brand"><span className="sheet-brand-mark"><Clapperboard size={21} /></span><span>CALLTIME<span className="brand-dot">.</span></span></div>
          <h1>Daily Call Sheet<span className="sheet-title-dot">.</span></h1>
          <p className="sheet-subtitle">A clear day starts with a clear call.</p>
          <div className="sheet-meta">
            <div><span>SHOOT DATE</span><strong>{date || 'Date to be confirmed'}</strong></div>
            <div><span>GENERAL CALL</span><strong>{formatTime(sheet.generalCallTime) || '—'}</strong></div>
            <div className="location-meta"><span>LOCATION</span><strong>{sheet.location || 'Location to be confirmed'}</strong></div>
          </div>
          {!hasDetails && <p className="sheet-hint">Add your shoot details in the editor to complete this call sheet.</p>}
        </header>
        <div className="sheet-body">
          <section className="sheet-section">
            <div className="sheet-section-heading"><div><span className="sheet-kicker">01 / THE DAY</span><h2>Scene schedule</h2></div><span className="sheet-count">{scenes.length} {scenes.length === 1 ? 'SCENE' : 'SCENES'}</span></div>
            {scenes.length ? (
              <div className="sheet-table">
                <div className="sheet-table-head"><span>SCENE</span><span>DESCRIPTION</span><span>SHOOT TIME</span></div>
                {scenes.map((scene, index) => (
                  <div className="sheet-table-row" key={scene.id || `preview-scene-${index}`}>
                    <strong>{scene.number || '—'}</strong><span>{scene.description || '—'}</span><span className="sheet-time">{formatTime(scene.time) || '—'}</span>
                  </div>
                ))}
              </div>
            ) : <p className="sheet-empty">Scene schedule will appear here once added.</p>}
          </section>
          <section className="sheet-section">
            <div className="sheet-section-heading"><div><span className="sheet-kicker">02 / THE PEOPLE</span><h2>Cast &amp; talent</h2></div><span className="sheet-count">{cast.length} {cast.length === 1 ? 'PERSON' : 'PEOPLE'}</span></div>
            {cast.length ? (
              <div className="sheet-table">
                <div className="sheet-table-head cast-table-head"><span>NAME</span><span>CHARACTER</span><span>CALL TIME</span></div>
                {cast.map((member, index) => (
                  <div className="sheet-table-row cast-table-row" key={member.id || `preview-cast-${index}`}>
                    <strong>{member.name || '—'}</strong><span>{member.character || '—'}</span><span className="sheet-time">{formatTime(member.callTime) || '—'}</span>
                  </div>
                ))}
              </div>
            ) : <p className="sheet-empty">Cast call times will appear here once added.</p>}
          </section>
        </div>
        <footer className="sheet-footer"><span>PLEASE ARRIVE 15 MINUTES BEFORE YOUR CALL TIME.</span><span>CALLTIME<span className="brand-dot">.</span></span></footer>
      </article>
      {!shared && <p className="preview-footnote no-print">Your call sheet is saved automatically on this device.</p>}
    </div>
  );
}

function InvalidShare({ onBack }) {
  return (
    <div className="invalid-share">
      <div className="invalid-card">
        <span className="invalid-icon"><X size={21} /></span>
        <p className="eyebrow">LINK NOT AVAILABLE</p>
        <h1>This call sheet link<br />doesn’t look right.</h1>
        <p>The link may be incomplete or the shared data could not be read.</p>
        <button className="button button-primary" onClick={onBack}>Go to my workspace</button>
      </div>
    </div>
  );
}

export default App;
