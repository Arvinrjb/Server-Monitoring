# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from django.db import models
from django.core.validators import MinValueValidator
from system.models import Server


class ServerStatus(models.Model):
    server = models.ForeignKey(
        Server,
        on_delete=models.CASCADE,
        related_name="statuses",
    )
    cpu_usage = models.FloatField(
        verbose_name="Cpu Usage",
        default=0, 
        blank=True, 
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    ram_usage =models.FloatField(
        verbose_name="Ram Usage", 
        default=0, 
        blank=True, 
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    disk_usage = models.FloatField(
        verbose_name="Disk Usage", 
        default=0, 
        blank=True, 
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    network_in = models.FloatField(
        verbose_name="network_in",
        default=0,
        blank=True, 
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    network_out = models.FloatField(
        verbose_name="network_out",
        default=0,
        blank=True, 
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    process_count = models.IntegerField(
        verbose_name="process_count",
        default=0,
        blank=True,
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    uptime_seconds = models.BigIntegerField(
        default=0,
        blank=True,
        null=True,
        validators=[MinValueValidator(0.0)]
    )
    lastupdate = models.DateTimeField(
        auto_now=True,
        blank=True, 
        null=True
    )

    class Meta:
        permissions = [
            (
                "view_all_statuses",
                "Can view all statuses"
            ),
            (
                "manage_statuses",
                "Can manage statuses"
            )
        ] 
        ordering = [
            "lastupdate",
            "id"
        ]
        constraints = [
            models.CheckConstraint(
                check=models.Q(cpu_usage__isnull=True) | (models.Q(cpu_usage__gte=0.0) & models.Q(cpu_usage__lte=100.0)),
                name="cpu_usage_range_0_100"
            ),
            models.CheckConstraint(
                check=models.Q(ram_usage__isnull=True) | (models.Q(ram_usage__gte=0.0) & models.Q(ram_usage__lte=100.0)),
                name="ram_usage_range_0_100"
            ),
            models.CheckConstraint(
                check=models.Q(disk_usage__isnull=True) | (models.Q(disk_usage__lte=100.0) & models.Q(disk_usage__gte=0.0)),
                name="disk_usage_range_0_100"
            ),
            models.CheckConstraint(
                check=models.Q(process_count__isnull=True) | models.Q(process_count__gte=0.0),
                name="process_count_gt_0"
            ),
            models.CheckConstraint(
                check=models.Q(network_in__isnull=True) | models.Q(network_in__gte=0.0),
                name="network_in_gt_0"
            ),
            models.CheckConstraint(
                check=models.Q(network_out__isnull=True) | models.Q(network_out__gte=0.0),
                name="network_out_gt_0"
            ),
            models.CheckConstraint(
                check=models.Q(uptime_seconds__isnull=True) | models.Q(uptime_seconds__gte=0.0),
                name="uptime_seconds_gt_0"
            )
        ]