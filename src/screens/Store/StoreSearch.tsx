import { useState } from 'react';
import { SearchIcon } from '@/components/icons/icons';
import styles from '@/screens/Home/SearchBox.module.css';

interface StoreSearchProps {
  initial: string;
  onSearch: (query: string) => void;
}

/** Searches Steam and GOG. An empty search goes back to featured games. */
export function StoreSearch({ initial, onSearch }: StoreSearchProps) {
  const [query, setQuery] = useState(initial);
  return (
    <form
      role="search"
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(query.trim());
      }}
    >
      <label className={styles.box}>
        <SearchIcon size={18} className={styles.icon} />
        <span className="visuallyHidden">Search Steam and GOG</span>
        <input
          type="search"
          className={styles.input}
          placeholder="Search Steam and GOG"
          maxLength={100}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
        />
      </label>
    </form>
  );
}
