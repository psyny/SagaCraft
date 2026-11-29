"""Rebuild one or more Storybook catalogue additions."""

from argparse import ArgumentParser

from storybook_catalogues import CATALOGUES, get_catalogue
from storybook_catalogues.catalogue import build


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("catalogues", nargs="+", choices=CATALOGUES)
    args = parser.parse_args()
    for key in args.catalogues:
        brushes, sprites = build(get_catalogue(key))
        print(f"{key}: {brushes} brushes, {sprites} sprites")


if __name__ == "__main__":
    main()
