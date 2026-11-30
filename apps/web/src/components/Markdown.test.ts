import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "./Markdown.tsx";

const render = (text: string, variant?: "template") => renderToStaticMarkup(createElement(Markdown, { text, variant }));

describe("Markdown", () => {
  it("renderiza titulo, lista y negrita cuando el texto es valido", () => {
    // Arrange
    const text = "# Titulo\n\n- uno\n- **dos**";

    // Act
    const html = render(text);

    // Assert
    expect(html).toBe('<div class="md "><h2>Titulo</h2><ul><li>uno</li><li><strong>dos</strong></li></ul></div>');
  });

  it("no genera bloques cuando el texto esta vacio", () => {
    // Arrange / Act
    const html = render("");

    // Assert
    expect(html).toBe('<div class="md "></div>');
  });

  it("seguridad: escapa HTML y scripts del texto subido", () => {
    // Arrange
    const text = '<script>alert(1)</script> <img src=x onerror=alert(1)>';

    // Act
    const html = render(text);

    // Assert
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("rellena celdas que faltan cuando una fila de tabla es mas corta", () => {
    // Arrange
    const text = "| A | B |\n|---|---|\n| 1 |";

    // Act
    const html = render(text);

    // Assert
    expect(html).toContain("<th>A</th><th>B</th>");
    expect(html).toContain("<tbody><tr><td>1</td><td></td></tr></tbody>");
  });

  it("resalta el hueco de plantilla con su ejemplo", () => {
    // Arrange
    const text = "Dato [QUE VA AQUI, ej: Madrid]";

    // Act
    const html = render(text, "template");

    // Assert
    expect(html).toContain('class="md md-template"');
    expect(html).toContain('<span class="ph">[QUE VA AQUI<span class="ph-eg">, ej: Madrid</span>]</span>');
  });
});
