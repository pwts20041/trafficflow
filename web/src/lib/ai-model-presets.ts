export const AI_MODEL_PRESETS = {
  auto: {
    label: 'Automatic (recommended)',
    description: 'Picks the best model for your GPU. On 4 GB cards (e.g. GTX 1050 Ti) uses a lighter model automatically.',
  },
  fast: {
    label: 'Fast — low memory',
    description: 'Smallest model. Use for long clips or laptops with 4 GB GPU memory.',
  },
  balanced: {
    label: 'Balanced',
    description: 'Good accuracy on most laptops and workstations.',
  },
  accurate: {
    label: 'Accurate',
    description: 'Higher accuracy. Needs about 6–8 GB GPU memory for long videos.',
  },
  best: {
    label: 'Best accuracy',
    description: 'Highest accuracy. Recommended only with 8 GB+ dedicated GPU.',
  },
} as const;

export type AiModelPreset = keyof typeof AI_MODEL_PRESETS;

export const AI_MODEL_PRESET_KEYS = Object.keys(AI_MODEL_PRESETS) as AiModelPreset[];

export function isAiModelPreset(value: string): value is AiModelPreset {
  return value in AI_MODEL_PRESETS;
}
