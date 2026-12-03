
# Extractor público de Mi Vejez

`scripts/scrape_mivejez.py` recopila los conjuntos de datos públicos que Mi Vejez
usa para mostrar información por comuna y los organiza en un documento Word por
región y comuna. Incluye los datos locales de servicios, municipio, salud,
cultura, tiempo libre, tradiciones y descuentos, además de los beneficios
nacionales publicados.

Requisitos: Python 3, Node.js 18 o posterior y `python-docx`.

```powershell
python -m pip install python-docx
python scripts\scrape_mivejez.py
```

El documento se genera en `exports\mivejez_publico.docx`. Para cambiar la
ubicación, usa `--output`, por ejemplo:

```powershell
python scripts\scrape_mivejez.py --output C:\datos\mivejez.docx
```

El extractor comprueba que la lista pública corresponda a las 346 comunas
antes de generar el archivo. Los datos pueden cambiar en el sitio; verifica con
la institución de origen los teléfonos, horarios, beneficios y condiciones.
El documento cubre los conjuntos locales por comuna y los beneficios nacionales;
no incluye noticias, cotizaciones, clima, promociones temporales ni páginas
externas enlazadas.
