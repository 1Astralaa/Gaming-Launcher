import { useState } from 'react';
import { useNavigate } from 'react-router';
import { SearchIcon } from '@/components/icons/icons';
import { useAppStore } from '@/state/appStore';
import styles from './SearchBox.module.css';

/** Searches the library by title or genre. Submitting opens Library with the results. */
export function SearchBox() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const setLibraryView = useAppStore((s) => s.setLibraryView);

  return (
    <form
      role="search"
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        const q = query.trim();
        // Search the whole library, not whichever store was last filtered.
        setLibraryView({ filter: 'all' });
        void navigate(q ? `/library?q=${encodeURIComponent(q)}` : '/library');
      }}
    >
      <label className={styles.box}>
        <SearchIcon size={18} className={styles.icon} />
        <span className="visuallyHidden">Search your library</span>
        <input
          type="search"
          className={styles.input}
          placeholder="Search your games"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
      </label>
    </form>
  );
}
