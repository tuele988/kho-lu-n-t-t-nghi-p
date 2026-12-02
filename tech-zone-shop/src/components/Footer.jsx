import React from 'react';
import { INK, IVORY } from '../theme';

export default function Footer() {
  return (
    <footer id="footer" className="font-body py-10 border-t text-center text-xs uppercase tracking-widest" style={{ backgroundColor: IVORY, borderColor: '#E4DFD3', color: '#8A8477' }}>
      <p className="font-display italic text-lg mb-2 normal-case tracking-normal" style={{ color: INK }}>Stylezone</p>
      <p>© 2026 Stylezone. All rights reserved.</p>
    </footer>
  );
}
