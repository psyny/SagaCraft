"""Rebuild one or more Storybook catalogue additions."""

from argparse import ArgumentParser
from importlib import import_module

from storybook_catalogues.catalogue import build


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("catalogues", nargs="+", choices=("local", "modern", "future"))
    args = parser.parse_args()
    for key in args.catalogues:
        module = import_module(f"storybook_catalogues.{key}")
        brushes, sprites = build(module.catalogue())
        print(f"{key}: {brushes} brushes, {sprites} sprites")


if __name__ == "__main__":
    main()
