import { Popover } from '@base-ui/react/popover';
import { useQuery } from '@tanstack/react-query';
import { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import { discoveryApi } from '@/api/misc';
import { queryKeys } from '@/api/queryKeys';
import { UserAvatar } from '@/components/common';
import { useDebouncedValue } from '@/hooks';
import { Icon } from '@/ui/Icon';

function searchUrl(term) {
  return '/search?q=' + encodeURIComponent(term);
}

function suggestions(data, term, t) {
  if (!data) return [];
  return [
    ...(data.users?.items ?? []).map((user) => ({
      to: '/u/' + user.username,
      group: 'users',
      primary: user.display_name,
      secondary: '@' + user.username,
      icon: <UserAvatar name={user.display_name} src={user.avatar_url} size={28} />,
    })),
    ...(data.tags?.items ?? []).map((tag) => ({
      to: '/tags/' + encodeURIComponent(tag.slug),
      group: 'tags',
      primary: '#' + tag.slug,
      secondary: t('explore.postsCount', { count: tag.posts_count }),
      icon: <Icon name="tag" />,
    })),
    ...(data.posts?.items ?? []).map((post) => ({
      to: '/posts/' + post.id,
      group: 'posts',
      primary: post.title || post.author.display_name,
      secondary: '@' + post.author.username,
      icon: <Icon name="file-text-o" />,
    })),
    {
      to: searchUrl(term),
      group: 'all',
      primary: t('search.seeAllResults'),
      secondary: '“' + term + '”',
      icon: <Icon name="search" />,
    },
  ];
}

export function SearchBar({ autoFocus = false, initialQuery = '' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const anchor = useRef(null);
  const input = useRef(null);
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = query.trim();
  const debounced = useDebouncedValue(term, 300);
  const ready = debounced.length >= 2 && debounced === term;
  const { data, isFetching } = useQuery({
    queryKey: queryKeys.searchPreview(debounced),
    queryFn: ({ signal }) => discoveryApi.search({ q: debounced, type: 'all' }, signal),
    enabled: ready && open,
    staleTime: 60_000,
  });
  const options = useMemo(() => suggestions(data, debounced, t), [data, debounced, t]);
  const expanded = open && ready && options.length > 0;
  const optionId = (index) => listId + '-' + index;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  function go(to) {
    close();
    navigate(to);
  }

  function handleKeys(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      close();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!ready || !options.length) return;
      event.preventDefault();
      const next =
        event.key === 'ArrowDown' ? (active + 1) % options.length : active <= 0 ? options.length - 1 : active - 1;
      setOpen(true);
      setActive(next);
      requestAnimationFrame(() => document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' }));
    }
  }

  return (
    <form
      role="search"
      ref={anchor}
      className="site-search"
      onSubmit={(event) => {
        event.preventDefault();
        if (term) go(expanded && options[active] ? options[active].to : searchUrl(term));
      }}
    >
      <button type="submit" aria-label={t('search.label')}>
        <Icon name="search" />
      </button>
      <input
        ref={input}
        role="combobox"
        aria-label={t('search.label')}
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={expanded && options[active] ? optionId(active) : undefined}
        aria-busy={isFetching}
        enterKeyHint="search"
        autoComplete="off"
        dir="auto"
        autoFocus={autoFocus}
        placeholder={t('search.placeholder')}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onBlur={close}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeys}
      />
      {isFetching && <Icon name="hourglass-half" />}
      {query && (
        <button
          type="button"
          aria-label={t('search.clear')}
          onClick={() => {
            setQuery('');
            close();
            input.current?.focus();
          }}
        >
          <Icon name="times" />
        </button>
      )}
      <Popover.Root open={expanded} onOpenChange={(next) => !next && close()}>
        <Popover.Portal>
          <Popover.Positioner className="ad-floating" anchor={anchor} align="start" sideOffset={4}>
            <Popover.Popup
              initialFocus={false}
              finalFocus={false}
              className="search-popup ad-popup"
              aria-label={t('search.label')}
            >
              <div id={listId} role="listbox" aria-label={t('search.label')}>
                {options.map((option, index) => (
                  <button
                    type="button"
                    tabIndex={-1}
                    key={option.to}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => go(option.to)}
                    onMouseEnter={() => setActive(index)}
                  >
                    {option.group !== 'all' && option.group !== options[index - 1]?.group && (
                      <span className="search-group">{t('search.' + option.group)}</span>
                    )}
                    <span className="search-result">
                      {option.icon}
                      <span>
                        <strong dir="auto">{option.primary}</strong>
                        <small dir="auto">{option.secondary}</small>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </form>
  );
}
