# Knowledge Base

[English](README.md) · [中文](README.zh-CN.md) · [Français](README.fr.md)

Knowledge Base es una base de conocimientos personal orientada al aprendizaje con ChatGPT. Convierte conversaciones en apuntes de lectura continua, ejemplos y soluciones interactivas, como un libro de texto.

Los cursos ofrecen lectura continua y un índice completo. Los apuntes pueden incluir ejemplos seleccionados; las soluciones admiten demostraciones matemáticas, métodos alternativos y explicaciones adicionales desplegables. ChatGPT puede organizar, editar y eliminar contenido mediante MCP, con posibilidad de deshacer la última operación. Se admiten Markdown, LaTeX, código, archivos adjuntos y registros privados de aprendizaje.

Por ejemplo: «Organiza lo que acabamos de estudiar en mi base de conocimientos» o «Deshaz el último cambio».

El proyecto está dirigido a ChatGPT, Codex y ChatGPT Sites para uso personal. La disponibilidad depende de la cuenta y los permisos de la plataforma. No se garantiza la compatibilidad con otros clientes de IA o servicios de alojamiento. La revisión con DeepSeek es opcional.

## Novedades

Las ilustraciones SVG se adaptan al ancho de lectura: cuando hay espacio se alinean con el texto cercano y en pantallas estrechas permanecen apiladas. Una corrección evita que los modelos matemáticos desaparezcan al volver a entrar en pantalla.

La búsqueda utiliza índices y facilita la detección de duplicados. Los apuntes y soluciones admiten ilustraciones SVG validadas y modelos matemáticos interactivos de carga bajo demanda. Las visualizaciones se han probado en un entorno de desarrollo independiente; las operaciones MCP alojadas y el rechazo de acceso a otros usuarios deben verificarse en cada despliegue.

Antes de actualizar una base de datos existente, haz una copia de seguridad y comprueba las migraciones 0018–0019 en una copia. Consulta la [guía de despliegue](docs/deployment.md).

## Primeros pasos

Se necesitan Node.js 22.13 o posterior y npm. Ejecuta `npm run install:ci`, `npm run db:migrate` y `npm run dev -- --hostname 127.0.0.1`, y abre la dirección local indicada. La identidad de desarrollo local requiere `npm run db:seed`, que también añade contenido de ejemplo: no lo ejecutes en una base de datos desplegada. La autenticación de desarrollo solo funciona en la interfaz de bucle local. Consulta la guía de [despliegue y MCP](docs/deployment.md) antes de crear un Site privado.

La aplicación utiliza React, TypeScript, Vinext, Drizzle, D1 y R2; las migraciones están en `drizzle/`. El complemento Sites Vite incluido conserva su propia [licencia](scripts/vite/sites-vite-plugin.LICENSE).

El proyecto se distribuye bajo la [licencia MIT](LICENSE). Los componentes de terceros conservan sus propias licencias; consulta los [avisos de terceros](THIRD_PARTY_NOTICES.md).

En la instantánea independiente anterior se verificaron localmente la instalación, la compilación, las migraciones D1 con una base vacía, el inicio y las operaciones básicas de MCP. Se desplegó un Site privado independiente y se inició sesión como propietario; aún no se han verificado la lectura y escritura MCP alojadas ni la denegación de acceso a otro usuario. Consulta el [despliegue](docs/deployment.md) y el [progreso del proyecto](PROGRESS.md).
