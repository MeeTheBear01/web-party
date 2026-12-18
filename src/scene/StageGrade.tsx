import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { memo } from 'react'

/** Lightweight film grade shared by hub and play: bloom on lights + tone mapping + vignette. */
export const StageGrade = memo(function StageGrade({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) return null

  return (
    <EffectComposer multisampling={0}>
      <Bloom luminanceThreshold={0.78} mipmapBlur intensity={0.38} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette eskil={false} offset={0.18} darkness={0.55} />
    </EffectComposer>
  )
})
