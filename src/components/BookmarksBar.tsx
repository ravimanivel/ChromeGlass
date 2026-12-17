import React from 'react';
import { Folder, Globe, Star } from 'lucide-react';
import { BookmarkItem, INTERNAL_URLS } from '../../shared/types';

interface BookmarksBarProps {
  bookmarks: BookmarkItem[];
  onNavigate: (url: string) => void;
  onOpenBookmarksManager: () => void;
}

export const BookmarksBar: React.FC<BookmarksBarProps> = ({
  bookmarks,
  onNavigate,
  onOpenBookmarksManager,
}) => {
  const barItems = bookmarks.filter((b) => !b.folder || b.folder === 'Bookmarks Bar');
  const otherFolders = Array.from(
    new Set(bookmarks.filter((b) => b.folder && b.folder !== 'Bookmarks Bar').map((b) => b.folder))
  );

  return (
    <div className="bookmarks-bar">
      <div className="bookmarks-bar-items">
        {barItems.length === 0 ? (
          <button
            type="button"
            className="bookmark-pill"
            onClick={() => onNavigate(INTERNAL_URLS.BOOKMARKS)}
          >
            <Star size={12} style={{ color: 'var(--cg-accent)' }} />
            <span>Add bookmarks to your Bookmarks Bar</span>
          </button>
        ) : (
          barItems.slice(0, 16).map((bm) => (
            <button
              key={bm.id}
              type="button"
              className="bookmark-pill"
              title={`${bm.title}\n${bm.url}`}
              onClick={() => onNavigate(bm.url)}
            >
              {bm.favicon ? (
                <img
                  src={bm.favicon}
                  alt=""
                  width={13}
                  height={13}
                  style={{ borderRadius: 2, flexShrink: 0 }}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <Globe size={12} style={{ opacity: 0.7, flexShrink: 0 }} />
              )}
              <span className="bookmark-pill-title glass-text">{bm.title}</span>
            </button>
          ))
        )}

        {otherFolders.slice(0, 4).map((folder) => (
          <button
            key={folder}
            type="button"
            className="bookmark-pill"
            title={`Folder: ${folder}`}
            onClick={onOpenBookmarksManager}
          >
            <Folder size={12} style={{ color: 'var(--cg-accent)', flexShrink: 0 }} />
            <span className="bookmark-pill-title glass-text">{folder}</span>
          </button>
        ))}
      </div>

      <button
        type="button"
        className="bookmark-pill"
        style={{ flexShrink: 0, opacity: 0.8 }}
        title="Open Bookmark Manager"
        onClick={onOpenBookmarksManager}
      >
        <Star size={12} />
        <span>All</span>
      </button>
    </div>
  );
};
