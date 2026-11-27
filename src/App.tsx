/*
 * File: src/App.tsx
 * Author: Nipuna Lakruwan
 * Date: 2026-11-28
 * Action: Added (new file; previously none)
 * Description: Root component for Soundwave Art Studio. Hydrates initial configuration from
 *              shareable `#preset=...` URL hashes when present, otherwise boots directly into
 *              the Swiss editorial studio with the Midnight Synth procedural track ready to play.
 */

import React, { useState } from 'react';
import { DEFAULT_STUDIO_CONFIG, type StudioConfig } from './types/soundwave';
import { decodeShareablePreset } from './engine/presetCodec';
import { StudioView } from './components/StudioView';

export const App: React.FC = () => {
  const [config, setConfig] = useState<StudioConfig>(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#preset=')) {
      const decoded = decodeShareablePreset(hash.slice('#preset='.length));
      if (decoded) {
        return decoded;
      }
    }
    return DEFAULT_STUDIO_CONFIG;
  });

  return <StudioView config={config} onChangeConfig={setConfig} />;
};

export default App;
