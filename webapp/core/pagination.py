
# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from rest_framework.pagination import PageNumberPagination, LimitOffsetPagination, CursorPagination

class PagePagination(PageNumberPagination):
    page_size = 10
    page_query_param = 'page_size'
    page_size_query_param = 'size'
    max_page_size = 100


class ApiPagination(LimitOffsetPagination):
    default_limit = 10
    limit_query_param = 'limit'
    offset_query_param = 'offset'
    max_limit = 100


class ServersCursorPagination(CursorPagination):
    page_size = 10
    ordering = "-lastseen"
    cursor_query_param = 'cursor'


class AlertsCursorPagination(CursorPagination):
    page_size = 10
    ordering = "-created_at"
    cursor_query_param = 'cursor'