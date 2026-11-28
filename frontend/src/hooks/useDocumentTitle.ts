import { useEffect } from 'react';

/**
 * Sets a unique document title and optional meta description for the active view.
 */
export function useDocumentTitle(title: string, description?: string): void {
  useEffect(() => {
    document.title = `${title} — GrievAI`;
    if (description) {
      const meta = document.querySelector('meta[name="description"]');
      if (meta) {
        meta.setAttribute('content', description);
      }
    }
  }, [title, description]);
}
