'use client'

import { createContext, useContext, useEffect, useState } from 'react'

export type PatronMode = 'travail' | 'admin'

type PatronModeContextType = {
  patronMode: PatronMode
  setPatronMode: (mode: PatronMode) => void
}

const PatronModeContext = createContext<PatronModeContextType>({
  patronMode: 'admin',
  setPatronMode: () => {},
})

export function PatronModeProvider({ children }: { children: React.ReactNode }) {
  const [patronMode, setPatronModeState] = useState<PatronMode>('admin')

  useEffect(() => {
    const stored = localStorage.getItem('patronMode') as PatronMode | null
    if (stored === 'travail' || stored === 'admin') setPatronModeState(stored)
  }, [])

  function setPatronMode(mode: PatronMode) {
    setPatronModeState(mode)
    localStorage.setItem('patronMode', mode)
  }

  return (
    <PatronModeContext.Provider value={{ patronMode, setPatronMode }}>
      {children}
    </PatronModeContext.Provider>
  )
}

export function usePatronMode() {
  return useContext(PatronModeContext)
}
