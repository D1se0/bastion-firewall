"""Ningún símbolo de la interfaz puede depender de una fuente que el paquete no instale."""
import glob
import os
import shutil
import subprocess
import unicodedata
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# fuentes que garantizan las dependencias del .deb
FAMILIES = ["DejaVu Sans", "Inter", "Vollkorn", "JetBrains Mono", "Noto Color Emoji"]


def covered():
    chars = set()
    for family in FAMILIES:
        out = subprocess.run(["fc-list", f":family={family}", "--format=%{charset}\n"],
                             capture_output=True, text=True, check=True).stdout
        for item in out.split():
            low, _, high = item.partition("-")
            chars.update(range(int(low, 16), int(high or low, 16) + 1))
    return chars


@unittest.skipUnless(shutil.which("fc-list"), "requiere fontconfig")
class Glyphs(unittest.TestCase):
    def test_all_ui_symbols_have_a_font(self):
        available = covered()
        missing = set()
        for path in glob.glob(os.path.join(ROOT, "ui/**/*.*"), recursive=True):
            with open(path, encoding="utf-8") as handle:
                for char in handle.read():
                    if ord(char) > 0x2000 and ord(char) not in available and unicodedata.category(char)[0] != "C":
                        missing.add(f"{char} U+{ord(char):04X}")
        self.assertEqual(missing, set())


if __name__ == "__main__":
    unittest.main()
