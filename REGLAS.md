# Reglas del juego

**Autor:** Juan Miguel León Gómez

## La hoja

- La hoja clásica tiene siete columnas: Nombre, Apellido, Ciudad o país, Animal, Fruta o verdura, Cosa y Color.
- El host puede quitar columnas, sumar otras sugeridas, como Marca, Deporte o Excusa para faltar, e inventar las suyas. Van de 2 a 8.
- También elige cuántas rondas se juegan (3, 5, 7 o 10) y cuánto dura cada una (60 o 90 segundos, 2 o 3 minutos, o sin límite).

## La letra

- En cada ronda le toca a una persona distinta frenar la ruleta. Si no lo hace en 15 segundos, para sola.
- La letra se sortea en el momento de frenar, con el generador criptográfico del sistema (`crypto.randomInt`): todas las que quedan tienen la misma probabilidad. El giro es la animación de una letra que ya se eligió.
- Ninguna letra se repite hasta que salgan todas.
- Con **Las fáciles** la ruleta tiene 20 letras. Con **Todas** entran también K, Ñ, Q, W, X, Y y Z.
- Si nadie puede con una letra, el host la cambia y la ronda empieza de nuevo.

## Escribir y cantar stop

1. Todas las hojas se abren al mismo tiempo.
2. Cada palabra debe empezar por la letra. Las mayúsculas y las tildes no importan. La Ñ y la N son letras distintas.
3. Un artículo al comienzo no estorba: «El Salvador» vale con E y con S.
4. Para cantar stop hay que tener todas las columnas llenas con la letra correcta.
5. Al cantar stop paran todos. Si el host eligió **10 segundos más**, los demás tienen ese tiempo para terminar.
6. La ronda también para cuando se acaba el tiempo o cuando el host la detiene.

## Puntos

| Respuesta | Puntos |
|---|---|
| Única en su columna | 100 |
| Repetida, aunque cambie una tilde o el artículo | 50 |
| Vacía, con otra letra o anulada | 0 |

Cantar stop no da puntos extra: la ventaja es dejar a los demás con la hoja a medias.

## La revisión

1. Revisa **quien frenó la ruleta** en esa ronda: abre las columnas una por una desde su hoja, y todos ven las respuestas en su pantalla.
2. Los demás buscan en internet si una respuesta cuenta: el botón **Buscar** la abre en otra pestaña.
3. Quien revisa marca **No vale** y la respuesta queda anulada. Si había una igual y solo queda una, esa pasa a valer 100.
4. El host también pasa las columnas y tiene la última palabra: toca cualquier respuesta, incluida la de quien revisa, y le pone 0, 50 o 100.
5. Mientras no empiece la ronda siguiente, se puede volver a la revisión y corregir.

## Final

- Gana quien sume más puntos. Los empates comparten puesto en el podio.
- **Una ronda más** sigue con los mismos puntos, para desempatar.
- **Nueva partida** conserva a las personas y borra los puntos.
- Quien llega durante la revisión entra en la ronda siguiente.
