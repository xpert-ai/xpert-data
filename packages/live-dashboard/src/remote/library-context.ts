import * as React from 'react'

/** Advances after the bridge has connected to a new conversation in the same library scope. */
export const LibraryContextRevision = React.createContext(0)

/** Keep completed reads; resume interrupted reads after the new context is ready. */
export function useLibraryRead<T>(key: string, read: () => Promise<T>) {
  const context = React.useContext(LibraryContextRevision)
  const completed = React.useRef<string>(), reader = React.useRef(read)
  reader.current = read
  const [state, setState] = React.useState<{ data?: T; loading: boolean; error: string }>({ loading: true, error: '' })
  React.useEffect(() => {
    if (completed.current === key) return
    completed.current = undefined
    let alive = true
    setState({ loading: true, error: '' })
    reader.current().then(data => {
      if (alive) { completed.current = key; setState({ data, loading: false, error: '' }) }
    }, error => {
      // A retained library will resume this read after the next bridge handshake.
      if (alive && !(error instanceof Error && error.message === 'Context changed')) {
        setState({ loading: false, error: error instanceof Error ? error.message : 'LIBRARY_READ_UNAVAILABLE' })
      }
    })
    return () => { alive = false }
  }, [key, context])
  return state
}
