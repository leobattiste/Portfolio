import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'No Paywall — A little less noise. A lot more reading.', description: 'Find publicly accessible articles and enjoy a calmer, beautifully simple reading experience.' };
export default function Layout({children}:{children:React.ReactNode}) {return <html lang="en"><body>{children}</body></html>}
