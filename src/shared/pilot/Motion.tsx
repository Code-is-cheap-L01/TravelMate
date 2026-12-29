import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react'
import { AccessibilityInfo, Modal, type ModalProps } from 'react-native'

// Default to no movement until the platform reports its preference.
const ReducedMotion = createContext(true)

export function MotionProvider({ children }: PropsWithChildren) {
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    let initial = true
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      initial = false
      setReduced(value)
    })
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (initial) setReduced(value)
    }).catch(() => {})
    return () => {
      initial = false
      subscription?.remove()
    }
  }, [])
  return <ReducedMotion.Provider value={reduced}>{children}</ReducedMotion.Provider>
}

export function useReducedMotion() {
  return useContext(ReducedMotion)
}

export function AppModal({ animationType, ...props }: ModalProps) {
  const reduced = useReducedMotion()
  return <Modal {...props} animationType={reduced ? 'none' : animationType} />
}
