# 0013. Sistema visual con tokens y gráficas aptas para daltonismo

- **Estado:** Aceptada
- **Fecha:** 2026-12-12
- **Relacionadas:** D-17, D-18; accesibilidad en el paso 14.4

## Contexto

La marca tiene cuatro colores (`#8847BA`, `#2D2327`, `#9BB1FF`, `#BFD7FF`) sin verde ni rojo. La app muestra muchas
cifras y gráficas (ingresos vs. gastos, categorías, patrimonio, tasas) y debe leerse bien en claro y oscuro, en celular y
escritorio, y por personas con daltonismo. El verde/rojo tradicional para ingreso/gasto falla para la deuteranopia.

## Decisión

- **Tokens de diseño** como variables CSS en `src/app/globals.css` (modo claro y oscuro), mapeados a Tailwind; los
  componentes de shadcn/ui los usan. Contraste de texto ≥ 4,5:1 y del foco ≥ 3:1, medidos.
- **Gráficas:** paleta categórica de 6 colores **en orden fijo** validada para daltonismo + gris "Otros"; nunca ciclar
  colores ni pasar de 6 categorías (`topWithOther`); **ingreso morado vs. gasto naranja** (no verde vs. rojo); un solo eje
  Y; barras ≤ 24 px; líneas de 2 px; tooltip en toda gráfica; leyenda solo con 2+ series; los montos llevan signo además
  de color; tabla "Ver como tabla" en las gráficas clave.
- **Navegación:** barra lateral oscura en escritorio; barra inferior + botón flotante "+" en celular; "Registrar"
  disponible en toda la app.

## Consecuencias

- **Buenas:** cambiar el tema es cambiar variables en un archivo; gráficas consistentes entre pantallas; nada depende solo
  del color.
- **Malas o a vigilar:** los colores semánticos (verde/rojo) se usan para texto de montos pero no en gráficas, lo que hay
  que recordar al crear una nueva; algunos colores de la paleta no llegan a 3:1 como relleno sobre fondo claro, por eso
  los valores siempre se muestran también como texto.

## Alternativas

- **Colores de Recharts por defecto:** no son de la marca ni están validados para daltonismo.
- **Verde/rojo para ingreso/gasto en gráficas:** convención común, pero inaccesible para parte de los usuarios.

## Referencias

`src/app/globals.css`, `src/components/charts/*`, [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md).
