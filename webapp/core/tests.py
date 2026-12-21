# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from rest_framework.test import APITestCase
from rest_framework import status
from django.test import SimpleTestCase, override_settings
from django.urls import reverse
from django.contrib.auth.models import Group
from accounts.models import User
from system.models import Server
from monitoring.models import ServerStatus
from alerts.models import Alert
from logs.models import Logs


class TestMainUrls(SimpleTestCase):
    def test_home_page(self):
        response = self.client.get(reverse("Home"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertContains(response, "Monitor Your Systems Easily")

    def test_dashboard(self):
            response = self.client.get('/dashboard/')
            self.assertEqual(response.status_code, status.HTTP_302_FOUND)
            
    def test_admin(self):
            response = self.client.get("/admin/")
            self.assertEqual(response.status_code, status.HTTP_302_FOUND)

    def test_admin_dashboard(self):
          response = self.client.get('/admin-dashboard')
          self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
    
    def test_health(self):
          response_0 = self.client.get("/health")
          response_1 = self.client.get("/health/")
          self.assertEqual(response_0.status_code, status.HTTP_200_OK)
          self.assertEqual(response_1.status_code, status.HTTP_200_OK)


@override_settings(CACHES={
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class TestMainApis(APITestCase):
    @classmethod
    def setUpTestData(cls):
        Group.objects.get_or_create(name="Client")
        cls.admin_user = User.objects.create_superuser(email="testuser@gmail.com", password="test123456")
        cls.normal_user = User.objects.create_user(email="testuser2@gmail.com", password="test123456")
        cls.server = Server.objects.create(
            user=cls.normal_user,
            hostname='server-01',
            ipaddress='192.168.1.10',
            os='Ubuntu 22.04',
            status='online'
        )
        cls.server_status = ServerStatus.objects.create(
                server=cls.server,
                cpu_usage=10.0,
                ram_usage=10.0,
                disk_usage=10.0,
                network_in=0.0,
                network_out=0.0,
                process_count=0.0,
                uptime_seconds=10000.0
        )
        cls.alert = Alert.objects.create(
            server=cls.server,
            title="Test Alert Title",
            message="Test Alert message",
            level="INFO",            
        )
        cls.log = Logs.objects.create(
            server=cls.server,
            level="INFO",            
        )

    # servers list API
    def test_dashboard_admin_redirect(self):
        self.client.force_login(user=self.admin_user)
        response = self.client.get("/dashboard/")
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertEqual(response.url, "/admin-dashboard")

    def test_servers_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/servers/")
        response_1 = self.client.get(f"/api/servers/{self.server.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["hostname"], "server-01")

    def test_servers_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/servers/")
        response_1 = self.client.get(f"/api/servers/{self.server.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)

    def test_servers(self):
        response = self.client.get("/api/servers/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


    # add server API
    def test_addserver_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/addserver/")
        response_1 = self.client.get(f"/api/addserver/{self.server.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["hostname"], "server-01")

    def test_addserver_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/addserver/")
        response_1 = self.client.get(f"/api/addserver/{self.server.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)

    def test_addserver(self):
        response = self.client.get("/api/addserver/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


    # profile API
    def test_profile_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/profile/")
        response_1 = self.client.get(f"/api/profile/{self.admin_user.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["email"], self.admin_user.email)
    
    def test_profile_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/profile/")
        response_1 = self.client.get(f"/api/profile/{self.normal_user.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["email"], self.normal_user.email)

    def test_profile(self):
        response = self.client.get("/api/profile/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


    # alerts API
    def test_alerts_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/alerts/")
        response_1 = self.client.get(f"/api/alerts/{self.alert.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["message"], self.alert.message)
    
    def test_alerts_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/alerts/")
        response_1 = self.client.get(f"/api/alerts/{self.alert.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["message"], self.alert.message)

    def test_alerts(self):
        response = self.client.get("/api/alerts/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


    # logs API
    def test_logs_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/logs/")
        response_1 = self.client.get(f"/api/logs/{self.log.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["message"], self.log.message)
    
    def test_logs_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/logs/")
        response_1 = self.client.get(f"/api/logs/{self.log.id}/")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["message"], self.log.message)

    def test_logs(self):
        response = self.client.get("/api/logs/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)   