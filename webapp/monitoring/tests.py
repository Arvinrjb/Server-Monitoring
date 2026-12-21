# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from django.contrib.auth.models import Group
from django.test import TestCase
from django.db import IntegrityError, transaction
from monitoring.models import ServerStatus
from accounts.models import User
from system.models import Server



class ServerStatusesTest(TestCase):
    def setUp(self):
        Group.objects.get_or_create(name='Client')
        self.user = User.objects.create_user(email='testuser@gmail.com', password='password123')
        self.server = Server.objects.create(
            user=self.user,
            hostname='server-01',
            ipaddress='192.168.1.10',
            os='Ubuntu 22.04',
            status='online'
        )
        self.obj = ServerStatus.objects.create(server=self.server)

    def test_multiple_constraints(self):
            self.obj.cpu_usage = -10.0
            with self.assertRaises(IntegrityError), transaction.atomic():
                self.obj.save()
            
            self.obj.cpu_usage = 10.0
            self.obj.ram_usage = -10.0
            with self.assertRaises(IntegrityError), transaction.atomic():
                 self.obj.save()
            
            self.obj.ram_usage = 10.0
            self.obj.disk_usage = -10.0
            with self.assertRaises(IntegrityError), transaction.atomic():
                 self.obj.save()
            
