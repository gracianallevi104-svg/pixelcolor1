# 🎨 PixelColor — Guía de instalación y deploy

## ¿Qué hay en este proyecto?

```
pixelcolor/
├── server.js          ← Backend (Node.js + Express)
├── package.json       ← Dependencias
├── public/
│   └── index.html     ← Frontend completo
└── data/              ← Se crea solo al arrancar
    ├── pixelcolor.db  ← Base de datos SQLite
    └── uploads/       ← Archivos subidos
```

---

## OPCIÓN A — Railway (recomendado, sin tocar servidores)

Railway es gratis para proyectos pequeños y el deploy se hace en 3 clics.

### Paso 1 — Subir el código a GitHub

1. Creá una cuenta en https://github.com si no tenés.
2. Creá un repositorio nuevo (botón verde "New").
3. Subí los archivos: arrastrá la carpeta `pixelcolor` al repositorio,
   o usá GitHub Desktop (https://desktop.github.com).

### Paso 2 — Crear proyecto en Railway

1. Andá a https://railway.app y hacé login con GitHub.
2. Click en **"New Project"** → **"Deploy from GitHub repo"**.
3. Elegí el repositorio que acabás de subir.
4. Railway detecta Node.js automáticamente.

### Paso 3 — Configurar variables de entorno

En Railway, andá a tu proyecto → pestaña **"Variables"** → agregá:

| Variable      | Valor (ejemplo)                        |
|---------------|----------------------------------------|
| `JWT_SECRET`  | `cambia_esto_por_algo_largo_y_random`  |
| `PORT`        | `3000`                                 |

> ⚠️ El JWT_SECRET puede ser cualquier texto largo. Ej: `pixelcolor_2024_xK9mQw3z`

### Paso 4 — Generar dominio público

En Railway → pestaña **"Settings"** → **"Generate Domain"**.
Te da una URL tipo `pixelcolor-production.up.railway.app`. ¡Listo!

---

## OPCIÓN B — En tu propia computadora (para probar)

### Requisitos

- Node.js v18 o superior → https://nodejs.org (descargá la versión LTS)
- Verificá que esté instalado abriendo la terminal y escribiendo:
  ```
  node --version
  ```
  Tiene que aparecer algo como `v18.x.x` o mayor.

### Pasos

1. **Abrí la terminal** (en Windows: botón derecho en la carpeta → "Abrir en Terminal"
   o buscá "PowerShell" en el menú inicio).

2. **Entrá a la carpeta del proyecto:**
   ```
   cd pixelcolor
   ```

3. **Instalá las dependencias** (solo la primera vez):
   ```
   npm install
   ```

4. **Arrancá el servidor:**
   ```
   npm start
   ```

5. **Abrí el navegador** en:
   ```
   http://localhost:3000
   ```

Para detener el servidor: presioná `Ctrl + C` en la terminal.

---

## OPCIÓN C — VPS Linux (Ubuntu/Debian)

Si tenés un VPS, conectate por SSH y ejecutá:

```bash
# 1. Instalar Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# 2. Subir el proyecto (desde tu PC con scp o FileZilla)
# O clonarlo si lo subiste a GitHub:
git clone https://github.com/TU_USUARIO/pixelcolor.git
cd pixelcolor

# 3. Instalar dependencias
npm install

# 4. Crear archivo de variables de entorno
echo "JWT_SECRET=cambia_esto_por_algo_secreto" > .env

# 5. Instalar PM2 para que corra en background
sudo npm install -g pm2

# 6. Arrancar con PM2
pm2 start server.js --name pixelcolor

# 7. Para que arranque solo si se reinicia el servidor
pm2 startup
pm2 save
```

Para ver los logs: `pm2 logs pixelcolor`
Para detener: `pm2 stop pixelcolor`

---

## Variables de entorno

| Variable    | Descripción                                     | Default                    |
|-------------|-------------------------------------------------|----------------------------|
| `PORT`      | Puerto donde corre el servidor                  | `3000`                     |
| `JWT_SECRET`| Clave secreta para tokens de sesión             | valor de prueba (¡cambialo!)|
| `DATA_DIR`  | Carpeta donde se guardan DB y uploads           | `./data`                   |

---

## Funcionalidades

### Para los usuarios
- ✅ Crear cuenta / iniciar sesión
- ✅ Ver galería de pixel arts publicados
- ✅ Buscar pixel arts por título o autor
- ✅ Colorear pixel arts por número
- ✅ Progreso guardado automáticamente en la nube
- ✅ Deshacer / Rehacer (Ctrl+Z / Ctrl+Y)
- ✅ Zoom hacia el cursor (rueda del mouse)
- ✅ Desplazamiento con click derecho
- ✅ Highlight dorado al seleccionar color
- ✅ Completado solo cuando TODOS los píxeles son correctos
- ✅ Exportar PNG terminado

### Para publicar
- ✅ Subir una imagen y elegir resolución (16×16 a 128×128)
- ✅ Conversión automática a pixel art con paleta reducida
- ✅ Publicar con título y descripción
- ✅ Ver y eliminar tus propias publicaciones

---

## Preguntas frecuentes

**¿Se pierde la base de datos si reinicio Railway?**
En Railway, los datos en disco **sí se pierden** al redeploy. Para producción real,
se recomienda usar Railway's PostgreSQL plugin o subir los datos a un volumen.
Para uso personal/pequeño, Railway es suficiente durante semanas sin redeploy.

**¿Cuántas personas pueden usar esto al mismo tiempo?**
SQLite maneja bien decenas de usuarios concurrentes. Para cientos, migrá a PostgreSQL.

**¿Cómo cambio el JWT_SECRET?**
Los usuarios tendrán que volver a iniciar sesión, pero no se pierden datos.

---

## Atajos de teclado (en el modo de colorear)

| Tecla         | Acción                        |
|---------------|-------------------------------|
| `Ctrl+Z`      | Deshacer                      |
| `Ctrl+Y`      | Rehacer                       |
| `E`           | Activar/desactivar borrador   |
| `1` – `9`     | Seleccionar color de paleta   |
| `+` / `-`     | Zoom in / out                 |
| Rueda mouse   | Zoom hacia el cursor          |
| Click derecho | Desplazarse por el canvas     |
