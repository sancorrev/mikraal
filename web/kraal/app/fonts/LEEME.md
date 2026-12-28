# Fuentes

Servidas por la propia app, sin llamar a Google (paquete 01). Licencia SIL Open Font License: `OFL-*.txt`.

- `BricolageGrotesque.woff2`: Bricolage Grotesque variable (`opsz` 12–96, `wght` 200–800), con `wdth` fijado a 100.
- `Inter.woff2`: Inter variable (`opsz`, `wght`).

Origen: `github.com/google/fonts` (`ofl/bricolagegrotesque`, `ofl/inter`). Reducidas a latín, con lo que piden castellano,
catalán, valenciano y euskera (`·`, `Ŀŀ`, `€`, comillas y flechas), con:

```
pyftsubset <fuente>.ttf --unicodes="U+0000-00FF,U+0131,U+013F-0140,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2190-2193,U+2212,U+2215" --layout-features='*' --flavor=woff2
```
