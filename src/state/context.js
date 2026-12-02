import { createContext, useContext } from 'react'

export const DeviceCtx = createContext(null)
export const PrefsCtx = createContext(null)

export function useDevice() {
  return useContext(DeviceCtx)
}

export function usePrefs() {
  return useContext(PrefsCtx)
}
