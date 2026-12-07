import { regionOfKey, type RegionId } from '../../../lib/bodyMap'

/** Dal muscolo della scheda alla regione della mappa (stesso legame della mappa del corpo). */
export const MUSCLE_BARS_LABEL = { regionOf: (key: string): RegionId | null => regionOfKey(key) }
