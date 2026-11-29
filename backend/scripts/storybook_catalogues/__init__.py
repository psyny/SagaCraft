"""Storybook's local and setting-specific art sources."""

from functools import cache
from importlib import import_module

CATALOGUES = ("local", "modern", "future")


@cache
def get_catalogue(key):
    return import_module(f"storybook_catalogues.{key}").catalogue()
