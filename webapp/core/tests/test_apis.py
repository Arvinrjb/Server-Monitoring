# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from io import StringIO
from django.contrib.auth.models import Group
from django.core.management import call_command
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase
from accounts.models import User
from system.models import Server
from monitoring.models import ServerStatus
from alerts.models import Alert
from logs.models import Logs


@override_settings(CACHES={
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}})
class TestMainApis(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_groups", stdout=StringIO())
        cls.admin_user = User.objects.create_superuser(email="testuser@gmail.com", password="test123456")
        cls.admin_user.groups.add(Group.objects.get(name="Admin"))
        cls.normal_user = User.objects.create_user(email="testuser2@gmail.com", password="test123456")
        cls.normal_user.groups.add(Group.objects.get(name="Client"))

        cls.server_normal = Server.objects.create(
            user=cls.normal_user,
            hostname='server-normal',
            ipaddress='192.168.1.10',
            os='Ubuntu 22.04',
            status='online'
        )

        cls.server_admin = Server.objects.create(
            user=cls.admin_user,
            hostname='server-admin',
            ipaddress='192.168.1.10',
            os='Ubuntu 22.04',
            status='offline'
        )
        cls.server_status_normal = ServerStatus.objects.create(
                server=cls.server_normal,
                cpu_usage=10.0,
                ram_usage=10.0,
                disk_usage=10.0,
                network_in=0.0,
                network_out=0.0,
                process_count=0.0,
                uptime_seconds=10000.0
        )
        cls.server_status_admin = ServerStatus.objects.create(
                server=cls.server_admin,
                cpu_usage=20.0,
                ram_usage=20.0,
                disk_usage=20.0,
                network_in=0.0,
                network_out=0.0,
                process_count=0.0,
                uptime_seconds=20000.0
        )
        cls.alert_normal = Alert.objects.create(
            server=cls.server_normal,
            title="Test Alert Title normal user",
            message="Test Alert message",
            level="INFO",            
        )
        cls.alert_admin = Alert.objects.create(
            server=cls.server_admin,
            title="Test Alert Title admin user",
            message="Test Alert message",
            level="INFO",            
        )
        cls.log_normal = Logs.objects.create(
            server=cls.server_normal,
            level="INFO",
            message="Test Log message normal user"
        )
        cls.log_admin = Logs.objects.create(
            server=cls.server_admin,
            level="INFO",
            message="Test Log message admin user"
        )
        cls.test_data_addserver = {
            "ipaddress": "192.168.100.110",
            "hostname": "Debian",
            "os": "Debian 13",
            "status": "online"
        }
        cls.test_data_profile = {
            "bio": "test bio profile",
            "phone_number": "09000000000",
            "telegram_id": "test",
            "first_name": "test first name",
            "last_name": "test last name"
        }
        cls.test_data_alert = {
            "message": "test message",
            "level": "ERROR",
            "is_active": False
        }
        cls.test_data_log = {
            "level": "INFO",
            "message": "Test log"
        }


    # servers list API
    def test_servers_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/servers/")
        response_1 = self.client.get(f"/api/servers/{self.server_admin.id}/")
        response_2 = self.client.get(f"/api/servers/{self.server_normal.id}/")
        request_0 = self.client.post("/api/servers/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["hostname"], "server-admin")
        self.assertEqual(response_2.data["hostname"], "server-normal")

    def test_servers_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/servers/")
        response_1 = self.client.get(f"/api/servers/{self.server_admin.id}/")
        response_2 = self.client.get(f"/api/servers/{self.server_normal.id}/")
        request_0 = self.client.post("/api/servers/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response_2.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.data["hostname"], "server-normal")

    def test_servers(self):
        response_0 = self.client.get("/api/servers/")
        response_1 = self.client.get(f"/api/servers/{self.server_admin.id}/")
        response_2 = self.client.get(f"/api/servers/{self.server_normal.id}/")
        request_0 = self.client.post("/api/servers/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_2.status_code, status.HTTP_403_FORBIDDEN)



    # add server API
    def test_addserver_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/addserver/")
        response_1 = self.client.get(f"/api/addserver/{self.server_admin.id}/")
        response_2 = self.client.get(f"/api/addserver/{self.server_normal.id}/")
        request_0 = self.client.post("/api/addserver/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["hostname"], "server-admin")

    def test_addserver_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/addserver/")
        response_1 = self.client.get(f"/api/addserver/{self.server_normal.id}/")
        response_2 = self.client.get(f"/api/addserver/{self.server_admin.id}/")
        request_0 = self.client.post("/api/addserver/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_404_NOT_FOUND)


    def test_addserver(self):
        response_0 = self.client.get("/api/addserver/")
        response_1 = self.client.get(f"/api/addserver/{self.server_normal.id}/")
        response_2 = self.client.get(f"/api/addserver/{self.server_admin.id}/")
        request_0 = self.client.post("/api/addserver/", self.test_data_addserver, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_2.status_code, status.HTTP_403_FORBIDDEN)


    # profile API
    def test_profile_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/profile/")
        response_1 = self.client.get(f"/api/profile/{self.admin_user.id}/")
        response_2 = self.client.get(f"/api/profile/{self.admin_user.id}/")
        request_0 = self.client.put(f"/api/profile/{self.admin_user.id}/", self.test_data_profile, format="json")
        request_1 = self.client.put(f"/api/profile/{self.normal_user.id}/", self.test_data_profile, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_200_OK)
        self.assertEqual(request_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["email"], self.admin_user.email)
    
    def test_profile_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/profile/")
        response_1 = self.client.get(f"/api/profile/{self.normal_user.id}/")
        response_2 = self.client.get(f"/api/profile/{self.admin_user.id}/")
        request_0 = self.client.put(f"/api/profile/{self.normal_user.id}/", self.test_data_profile, format="json")
        request_1 = self.client.put(f"/api/profile/{self.admin_user.id}/", self.test_data_profile, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(request_1.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response_1.data["email"], self.normal_user.email)

    def test_profile(self):
        response_0 = self.client.get("/api/profile/")
        request_0 = self.client.put(f"/api/profile/{self.admin_user.id}/", self.test_data_profile, format="json")
        request_1 = self.client.put(f"/api/profile/{self.normal_user.id}/", self.test_data_profile, format="json")
        response_1 = self.client.get(f"/api/profile/{self.normal_user.id}/")
        response_2 = self.client.get(f"/api/profile/{self.admin_user.id}/")
        self.assertEqual(request_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(request_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_2.status_code, status.HTTP_403_FORBIDDEN)


    # alerts API
    def test_alerts_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/alerts/")
        response_1 = self.client.get(f"/api/alerts/{self.alert_admin.id}/")
        response_2 = self.client.get(f"/api/alerts/{self.alert_admin.id}/")
        request_0 = self.client.put(f"/api/alerts/{self.alert_admin.id}/", self.test_data_alert, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.data["message"], self.alert_admin.message)
    
    def test_alerts_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/alerts/")
        response_1 = self.client.get(f"/api/alerts/{self.alert_normal.id}/")
        response_2 = self.client.get(f"/api/alerts/{self.alert_admin.id}/")
        request_0 = self.client.put(f"/api/alerts/{self.alert_normal.id}/", self.test_data_alert, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(response_1.data["message"], self.alert_normal.message)

    def test_alerts(self):
        response_0 = self.client.get("/api/alerts/")
        response_1 = self.client.get(f"/api/alerts/{self.alert_admin.id}/")
        response_2 = self.client.get(f"/api/alerts/{self.alert_normal.id}/")
        request_0 = self.client.put(f"/api/alerts/{self.alert_admin.id}/", self.test_data_alert, format="json")
        request_1 = self.client.put(f"/api/alerts/{self.alert_normal.id}/", self.test_data_alert, format="json")
        self.assertEqual(request_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(request_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_2.status_code, status.HTTP_403_FORBIDDEN)


    # logs API
    def test_logs_admin_user(self):
        self.client.force_login(user=self.admin_user)
        response_0 = self.client.get("/api/logs/")
        response_1 = self.client.get(f"/api/logs/{self.log_admin.id}/")
        response_2 = self.client.get(f"/api/logs/{self.log_normal.id}/")
        request_0 = self.client.put(f"/api/logs/{self.log_admin.id}/", self.test_data_log, format="json")
        request_1 = self.client.put(f"/api/logs/{self.log_normal.id}/", self.test_data_log, format="json")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(request_1.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_1.data["message"], self.log_admin.message)
    
    def test_logs_normal_user(self):
        self.client.force_login(user=self.normal_user)
        response_0 = self.client.get("/api/logs/")
        response_1 = self.client.get(f"/api/logs/{self.log_normal.id}/")
        response_2 = self.client.get(f"/api/logs/{self.log_admin.id}/")
        request_0 = self.client.put(f"/api/logs/{self.log_admin.id}/", self.test_data_log, format="json")
        request_1 = self.client.put(f"/api/logs/{self.log_normal.id}/", self.test_data_log, format="json")
        self.assertEqual(response_0.status_code, status.HTTP_200_OK)
        self.assertEqual(response_1.status_code, status.HTTP_200_OK)
        self.assertEqual(response_2.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(request_0.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(request_1.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(response_1.data["message"], self.log_normal.message)

    def test_logs(self):
        response_0 = self.client.get("/api/logs/")
        response_1 = self.client.get(f"/api/logs/{self.log_normal.id}/")
        response_2 = self.client.get(f"/api/logs/{self.log_admin.id}/")
        request_0 = self.client.put(f"/api/logs/{self.log_admin.id}/", self.test_data_log, format="json")
        request_1 = self.client.put(f"/api/logs/{self.log_normal.id}/", self.test_data_log, format="json")
        self.assertEqual(response_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_1.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response_2.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(request_0.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(request_1.status_code, status.HTTP_403_FORBIDDEN)