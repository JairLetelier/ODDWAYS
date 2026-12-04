# Instalar Oddways

## 1. Google Sheets (datos)
1. Crea una planilla nueva en Google Sheets. No la compartas con nadie.
2. Abre Extensiones > Apps Script. Borra lo que haya, pega todo `Code.gs` y guarda.
3. Configuración del proyecto (engranaje) > Propiedades del script > agrega `CLAVE` con tu clave.
   Usa una clave larga (mínimo 8 caracteres) que no uses en otro lado.
4. Implementar > Nueva implementación > Aplicación web.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** (la clave protege los datos)
5. Autoriza los permisos. Google puede avisar que la app no está verificada; es tu propio script.
6. Copia la URL que termina en `/exec`.

## 2. GitHub (la página)
1. Abre `config.js` y pega la URL entre las comillas. Nunca escribas la clave aquí.
2. Crea un repositorio público y sube todos los archivos (Add file > Upload files).
3. Settings > Pages > Deploy from a branch > `main` / root > Save.
4. En unos minutos aparece tu link.

## 3. Teléfono
- Android (Chrome): menú ⋮ > Agregar a pantalla principal.
- iPhone (Safari): Compartir > Agregar a inicio.

## Notas
- El equipo recuerda la clave. Usa "Salir" en equipos ajenos.
- Tras 10 claves erróneas se bloquea 15 minutos.
- Si cambias `Code.gs`: Implementar > Administrar implementaciones > editar > Nueva versión.
- No edites las hojas a mano.
