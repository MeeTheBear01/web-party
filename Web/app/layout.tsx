import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Realistic Fishing — 2P Local Split-Screen',
  description: 'Local 2-player vertical split-screen 3D fishing via Unreal Engine 5 Pixel Streaming 2',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th">
      <body>{children}</body>
    </html>
  )
}
