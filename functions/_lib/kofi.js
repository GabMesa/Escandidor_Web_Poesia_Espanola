// SHA-256 de jo.example@example.com, identidad de prueba del webhook de Ko-fi.
export const KOFI_SAMPLE_HASH = '01cc5fd5b261193bfb5a816bd4c8d84de41891f5048e1bcb4889d48bb8875c25';

// También cubre las pruebas recibidas antes de filtrar el webhook.
export const realSupporters = `(SELECT * FROM supporters
  WHERE NOT (provider = 'kofi' AND provider_supporter_id = '${KOFI_SAMPLE_HASH}'))`;
