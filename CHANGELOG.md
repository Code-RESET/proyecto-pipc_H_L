# Cambios

## 0.1.0 · Fase A
- Login con correo y contraseña (Firebase Auth) y rol leído de `usuarios/{uid}`.
- Modo demo local sin Firebase, con franja de aviso.
- Inicio con revisiones, avance y cumplimiento.
- Nueva revisión con datos de la unidad y turnos.
- Revisión por sección: SÍ / NO / observación en los 462 puntos, contador por sección y notas del OOAD.
- Cerrar revisión: queda en solo lectura (lo impone la app y las reglas).
- Reporte imprimible en carta: CONCEPTO | SÍ | NO | OBSERVACIONES.
- Aviso de errores silenciosos: banner rojo y registro en `errores`.
- Reglas de Firestore con 24 pruebas en el emulador.
- PWA: instalable y abre sin internet después de la primera carga.
