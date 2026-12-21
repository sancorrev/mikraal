# Ficheros de muestra para Bruno

Todos son inventados y no contienen datos de nadie.

| Fichero | Para qué |
|---|---|
| `health-card-photo.jpg` | Foto de una «tarjeta sanitaria» de muestra. Lleva un segmento EXIF con una ubicación inventada para comprobar que el servidor la elimina. |
| `identity-document.pdf` | PDF mínimo de una página. |
| `not-a-pdf.pdf` | Cabecera de un ejecutable de Windows (512 bytes, sin código) con extensión `.pdf`: el servidor debe rechazarlo por su tipo real. |
