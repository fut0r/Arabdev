import { Alert, Button, Stack, Tab, Tabs, Icon } from '@/ui';

import { ContentOptions, EMPTY_METADATA, metadataOf } from '@/features/editor/ContentOptions';

import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useMediaQuery } from '@/hooks';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { apiErrorBody, errorMessage } from '@/api/errors';
import { mediaApi } from '@/api/misc';
import { draftsApi, postsApi } from '@/api/posts';
import { queryKeys } from '@/api/queryKeys';
import { ErrorState, Surface } from '@/components/common';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LoadingState } from '@/components/LoadingState';
import { useNotify } from '@/components/Notifier';
import { useCurrentUser } from '@/features/auth/AuthProvider';
import { ImageAttachment, isValidLink, LinkAttachment, TagInput } from '@/features/editor/Attachments';
import { PostEditor } from '@/features/editor/PostEditor';
import { PostPreview } from '@/features/editor/PostPreview';
import { TurnstileWidget, useTurnstile } from '@/features/security/Turnstile';
import { useSeo } from '@/utils/seo';
import { layout } from '@/theme/tokens';
import { isEditorEmpty } from '@/utils/html';
import { postPath } from '@/utils/post';
const BLANK = { metadata: EMPTY_METADATA, title: '', html: '', tags: [], linkUrl: '', image: null };
/**
 * Recovery entries are wrapped in an envelope with a save time and expire after 7 days, so an
 * unpublished draft does not sit in localStorage forever. Entries written before the envelope
 * existed have no `savedAt`, so their age is unknowable: they are discarded (and removed), not
 * treated as just-saved — granting them a fresh 7 days would defeat the expiry, and the recovery
 * copy is only a crash safety net; the post/draft itself still loads from the server.
 */
const RECOVERY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
function isStoredRecovery(value) {
  if (!value || typeof value !== 'object') return false;
  const data = value;
  return (
    typeof data.title === 'string' &&
    typeof data.html === 'string' &&
    Array.isArray(data.tags) &&
    typeof data.linkUrl === 'string' &&
    Boolean(data.metadata)
  );
}
/** Wrap a recovery payload (already a JSON string) in its expiry envelope for storage. */
function wrapRecovery(payloadJson) {
  const envelope = { savedAt: Date.now(), data: JSON.parse(payloadJson) };
  return JSON.stringify(envelope);
}
/** Read and unwrap a recovery entry, removing the key when it is expired, legacy or malformed. */
function readRecovery(key) {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return null; /* unavailable storage */
  }
  if (!raw) return null;
  let discard = false;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.savedAt === 'number' &&
      Number.isFinite(parsed.savedAt) &&
      Date.now() - parsed.savedAt <= RECOVERY_TTL_MS &&
      isStoredRecovery(parsed.data)
    ) {
      return parsed.data;
    }
    discard = true; // expired, legacy plain-format, or malformed envelope/payload
  } catch {
    discard = true; /* malformed JSON */
  }
  if (discard) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* unavailable storage */
    }
  }
  return null;
}
/** One page for writing a new post, continuing a draft, or editing a published post. */
export default function EditorPage() {
  const params = useParams();
  const rawPostId = params.postId ? String(params.postId).trim() : null;
  const postId = rawPostId && /^[0-9a-zA-Z]{1,16}$/.test(rawPostId) ? rawPostId : null;
  const draftId = params.draftId ? Number(params.draftId) : null;
  const { t } = useTranslation();
  const postQuery = useQuery({
    queryKey: ['post', postId ?? ''],
    queryFn: () => postsApi.get(postId),
    enabled: postId !== null,
  });
  const draftQuery = useQuery({
    queryKey: queryKeys.draft(draftId ?? 0),
    queryFn: () => draftsApi.get(draftId),
    enabled: draftId !== null,
  });
  const user = useCurrentUser();
  const source = postId !== null ? postQuery : draftId !== null ? draftQuery : null;
  if (source?.isPending) return <LoadingState minHeight={480} />;
  if (source?.isError) {
    return (
      <Surface>
        <ErrorState message={errorMessage(source.error, t)} />
      </Surface>
    );
  }
  if (postQuery.data && postQuery.data.author.id !== user.id) {
    return (
      <Surface>
        <ErrorState message={t('errors.not_post_author')} />
      </Surface>
    );
  }
  let initial = BLANK;
  if (postQuery.data) {
    const post = postQuery.data;
    initial = {
      metadata: metadataOf(post),
      title: post.title ?? '',
      html: post.content_html,
      tags: post.tags.map((tag) => tag.name),
      linkUrl: post.link_url ?? '',
      image: post.image,
    };
  } else if (draftQuery.data) {
    const draft = draftQuery.data;
    initial = {
      metadata: metadataOf(draft),
      revision: draft.revision,
      title: draft.title ?? '',
      html: draft.content_html,
      tags: draft.tags,
      linkUrl: draft.link_url ?? '',
      image: draft.image,
    };
  }
  return (
    <EditorWorkspace
      key={`${postId ?? 'new'}-${draftId ?? 'none'}`}
      initial={initial}
      postId={postId}
      draftId={draftId}
    />
  );
}
function EditorWorkspace({ initial, postId, draftId }) {
  const { t } = useTranslation();
  const { direction } = usePreferences();
  const split = useMediaQuery('(min-width: 1200px)');
  const navigate = useNavigate();
  const notify = useNotify();
  const queryClient = useQueryClient();
  const editing = postId !== null;
  useSeo({ title: editing ? t('editor.editTitle') : t('editor.createTitle'), noindex: true });
  const user = useCurrentUser();
  const recoveryKey = `arabdev.editor.v1.${user.id}.${postId ? `post-${postId}` : draftId ? `draft-${draftId}` : 'new'}`;
  const [recovery, setRecovery] = useState(() => readRecovery(recoveryKey));
  const [editorVersion, setEditorVersion] = useState(0);
  const [editorInitial, setEditorInitial] = useState(initial.html);
  const [metadata, setMetadata] = useState(initial.metadata);
  const [revision, setRevision] = useState(initial.revision);
  const [saveError, setSaveError] = useState(null);
  const [storageError, setStorageError] = useState(false);
  const [saved, setSaved] = useState(false);
  const saving = useRef(false);
  const latest = useRef('');
  const [title, setTitle] = useState(initial.title);
  const [html, setHtml] = useState(initial.html);
  const [tags, setTags] = useState(initial.tags);
  const [linkUrl, setLinkUrl] = useState(initial.linkUrl);
  const [image, setImage] = useState(initial.image);
  const [currentDraftId, setCurrentDraftId] = useState(draftId);
  const [view, setView] = useState('write');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(null);
  // Publishing is the one step bots are interested in, so it carries a token.
  const turnstile = useTurnstile({ action: 'publish_post', mode: 'invisible' });
  const [contentError, setContentError] = useState(null);
  const [linkError, setLinkError] = useState(null);
  const uploadedThisSession = useRef(new Set());
  const leaving = useRef(false);
  const touch = (setter) => (value) => {
    setter(value);
    setDirty(true);
  };
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (leaving.current || (!dirty && busy !== 'publish')) return false;
    return currentLocation.pathname !== nextLocation.pathname;
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const changeImage = (next) => {
    const previous = image;
    touch(setImage)(next);
    // Clean up an upload the user discarded before it was ever saved.
    if (previous && previous.id !== next?.id && uploadedThisSession.current.has(previous.id)) {
      void mediaApi.remove(previous.id).catch(() => undefined);
      uploadedThisSession.current.delete(previous.id);
    }
  };
  const payload = () => ({
    title: title.trim() || null,
    content_html: html,
    link_url: linkUrl.trim() || null,
    image_media_id: image?.id ?? null,
    tags,
    kind: metadata.kind,
    language: metadata.language,
    repository_url: metadata.repository_url,
    demo_url: metadata.demo_url,
    series_id: metadata.series_id,
    series_order: metadata.series_order,
  });
  const validLink = () => {
    if (isValidLink(linkUrl)) return true;
    setLinkError(t('errors.url_invalid'));
    return false;
  };
  const handleServerError = (error) => {
    const body = apiErrorBody(error);
    const field = body?.field ?? body?.errors?.[0]?.field;
    const message = errorMessage(error, t);
    if (field === 'link_url') setLinkError(message);
    else if (field === 'content_html' || body?.code === 'post_empty') setContentError(message);
    else notify(message, 'error');
  };
  const snapshot = JSON.stringify({
    title,
    html,
    tags,
    linkUrl,
    image,
    metadata,
    revision,
    savedDraftId: currentDraftId,
  });
  useLayoutEffect(() => {
    latest.current = snapshot;
  }, [snapshot]);
  useEffect(() => {
    if (!dirty || recovery || leaving.current) return;
    try {
      localStorage.setItem(recoveryKey, wrapRecovery(snapshot));
    } catch {
      queueMicrotask(() => setStorageError(true));
    }
  }, [snapshot, dirty, recovery, recoveryKey]);
  const saveDraft = async (automatic = false) => {
    if (saving.current || leaving.current || recovery) return;
    if (!validLink()) return;
    saving.current = true;
    const savingSnapshot = latest.current;
    setSaveError(null);
    setBusy('draft');
    try {
      const draft = currentDraftId
        ? await draftsApi.update(currentDraftId, { ...payload(), expected_revision: revision })
        : await draftsApi.create(payload());
      uploadedThisSession.current.clear();
      setCurrentDraftId(draft.id);
      setRevision(draft.revision);
      const unchanged = latest.current === savingSnapshot;
      if (unchanged) {
        setDirty(false);
        try {
          localStorage.removeItem(recoveryKey);
        } catch {
          /* unavailable */
        }
      }
      setSaved(true);
      queryClient.setQueryData(queryKeys.draft(draft.id), draft);
      void queryClient.invalidateQueries({ queryKey: ['drafts'] });
      if (!automatic) notify(t('editor.draftSaved'));
      try {
        localStorage.setItem(
          recoveryKey,
          wrapRecovery(
            JSON.stringify({ ...JSON.parse(latest.current), savedDraftId: draft.id, revision: draft.revision }),
          ),
        );
      } catch {
        /* local warning handled above */
      }
    } catch (error) {
      setSaveError(apiErrorBody(error)?.code === 'draft_conflict' ? t('editor.conflict') : errorMessage(error, t));
      if (!automatic) handleServerError(error);
    } finally {
      saving.current = false;
      setBusy(null);
    }
  };
  useEffect(() => {
    if (!dirty || editing || busy || saveError || recovery) return;
    const timer = window.setTimeout(() => {
      void saveDraft(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  });
  const publish = async () => {
    if (saving.current || recovery || saveError) return;
    setContentError(null);
    if (isEditorEmpty(html)) {
      setContentError(t('errors.post_empty'));
      return;
    }
    if (!validLink()) return;
    setBusy('publish');
    try {
      const post = editing
        ? await postsApi.update(postId, payload())
        : await postsApi.create(
            { ...payload(), draft_id: currentDraftId, expected_revision: revision },
            await turnstile.getToken(),
          );
      queryClient.setQueryData(queryKeys.post(post.id), post);
      if (post.public_id) queryClient.setQueryData(['post', post.public_id], post);
      for (const root of [
        'feed',
        'user-posts',
        'drafts',
        'tag-posts',
        'popular-tags',
        'profile',
        'trending',
        'browse',
      ]) {
        void queryClient.invalidateQueries({ queryKey: [root] });
      }
      notify(editing ? t('editor.updated') : t('editor.published'));
      leaving.current = true;
      try {
        localStorage.removeItem(recoveryKey);
      } catch {
        /* unavailable */
      }
      navigate(postPath(post), { replace: true });
    } catch (error) {
      if (apiErrorBody(error)?.code === 'draft_conflict') setSaveError(t('editor.conflict'));
      handleServerError(error);
      setBusy(null);
    } finally {
      turnstile.reset();
    }
  };
  const editorPane = (
    <Stack spacing={2.5} inert={busy === 'publish' ? true : undefined}>
      <ContentOptions value={metadata} onChange={touch(setMetadata)} />
      <PostEditor
        key={editorVersion}
        title={title}
        onTitleChange={touch(setTitle)}
        initialHtml={editorInitial}
        onHtmlChange={(value) => {
          setHtml(value);
          setDirty(true);
          if (contentError) setContentError(null);
        }}
        contentError={contentError}
      />
      <TagInput value={tags} onChange={touch(setTags)} />
      <div
        className="u-display-grid u-md-grid-template-columns-minmax-0-1fr-minmax-0-1fr u-gap-16 u-align-items-start"
        style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}
      >
        <ImageAttachment
          image={image}
          onChange={changeImage}
          onUploaded={(id) => uploadedThisSession.current.add(id)}
        />
        <LinkAttachment
          value={linkUrl}
          error={linkError}
          onChange={(value) => {
            touch(setLinkUrl)(value);
            setLinkError(null);
          }}
        />
      </div>
    </Stack>
  );
  const preview = <PostPreview title={title} html={html} tags={tags} image={image} linkUrl={linkUrl} />;
  return (
    <div>
      <Stack
        direction="row"
        spacing={1.5}
        className="u-align-items-center u-justify-content-space-between u-px-16 u-sm-px-0 u-py-12 u-sm-py-0 u-sm-mb-16 u-position-sticky u-sm-position-static u-z-index-3 u-bgcolor-paper u-sm-bgcolor-transparent u-border-bottom-1 u-sm-border-bottom-0 u-border-color-border"
        style={{ top: layout.appBarHeight }}
      >
        <h1 className="ad-h3 ad-truncate">{editing ? t('editor.editTitle') : t('editor.createTitle')}</h1>
        <Stack direction="row" spacing={1}>
          {!editing && (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Icon name="floppy-o" />}
              onClick={() => void saveDraft()}
              loading={busy === 'draft'}
              disabled={busy === 'publish' || Boolean(recovery) || Boolean(saveError)}
            >
              {t('editor.saveDraft')}
            </Button>
          )}
          <Button
            variant="contained"
            startIcon={
              <Icon name="paper-plane-o" style={{ transform: direction === 'rtl' ? 'scaleX(-1)' : undefined }} />
            }
            onClick={() => void publish()}
            loading={busy === 'publish'}
            disabled={busy === 'draft' || Boolean(recovery) || Boolean(saveError)}
          >
            {editing ? t('editor.update') : t('editor.publish')}
          </Button>
        </Stack>
      </Stack>

      {recovery && (
        <Alert
          severity="warning"
          className="u-mb-16"
          action={
            <Stack direction="row">
              <Button
                onClick={() => {
                  setTitle(recovery.title);
                  setHtml(recovery.html);
                  setTags(recovery.tags);
                  setLinkUrl(recovery.linkUrl);
                  setImage(recovery.image);
                  setMetadata(recovery.metadata);
                  setEditorInitial(recovery.html);
                  setEditorVersion((v) => v + 1);
                  if (!draftId && !postId && 'savedDraftId' in recovery && typeof recovery.savedDraftId === 'number') {
                    setCurrentDraftId(recovery.savedDraftId);
                    setRevision(recovery.revision);
                  }
                  if (draftId && recovery.revision) setRevision(recovery.revision);
                  setRecovery(null);
                  setDirty(true);
                }}
              >
                {t('editor.restore')}
              </Button>
              <Button
                onClick={() => {
                  try {
                    localStorage.removeItem(recoveryKey);
                  } catch {
                    /* unavailable */
                  }
                  setRecovery(null);
                }}
              >
                {t('editor.discardRecovery')}
              </Button>
            </Stack>
          }
        >
          {t('editor.recoveryFound')}
        </Alert>
      )}
      {storageError && (
        <Alert severity="warning" className="u-mb-16">
          {t('editor.storageFailed')}
        </Alert>
      )}
      {saveError && (
        <Alert severity="error" className="u-mb-16">
          {saveError}
          <Button
            onClick={() => {
              setSaveError(null);
              void saveDraft();
            }}
          >
            {t('editor.retrySave')}
          </Button>
          <Button
            disabled={busy !== null}
            onClick={async () => {
              if (!validLink()) return;
              setBusy('draft');
              try {
                const copy = await draftsApi.create(payload());
                queryClient.setQueryData(queryKeys.draft(copy.id), copy);
                void queryClient.invalidateQueries({ queryKey: ['drafts'] });
                leaving.current = true;
                navigate(`/drafts/${copy.id}`, { replace: true });
              } catch (error) {
                handleServerError(error);
              } finally {
                setBusy(null);
              }
            }}
          >
            {t('editor.saveCopy')}
          </Button>
        </Alert>
      )}
      <span role="status" className="ad-caption u-display-block u-mb-16">
        {busy === 'draft'
          ? t('editor.autosaving')
          : saved && !dirty
            ? t('editor.draftSaved')
            : dirty
              ? t('editor.localRecovery')
              : ''}
      </span>
      {/* Usually invisible: it only appears if Turnstile decides to ask something. */}
      <TurnstileWidget handle={turnstile} />

      {split ? (
        <div
          className="u-display-grid u-gap-24 u-align-items-start"
          style={{ gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)' }}
        >
          {editorPane}
          <Surface
            className="u-position-sticky u-overflow-y-auto"
            style={{ top: layout.appBarHeight + 16, maxHeight: `calc(100vh - ${layout.appBarHeight + 32}px)` }}
          >
            <h2 data-color="text.secondary" className="ad-overline u-px-24 u-pt-16 u-display-block">
              {t('editor.preview')}
            </h2>
            {preview}
          </Surface>
        </div>
      ) : (
        <>
          <Tabs value={view} onChange={(_, value) => setView(value)} className="u-mb-16 u-px-16 u-sm-px-0">
            <Tab value="write" label={t('editor.write')} />
            <Tab value="preview" label={t('editor.preview')} />
          </Tabs>
          <div className="u-px-12 u-sm-px-0 u-pb-16">
            <div style={{ display: view === 'write' ? 'block' : 'none' }}>{editorPane}</div>
            {view === 'preview' && <Surface>{preview}</Surface>}
          </div>
        </>
      )}

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('editor.leaveTitle')}
        description={t('editor.leaveBody')}
        confirmLabel={t('editor.leaveConfirm')}
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      />
    </div>
  );
}
