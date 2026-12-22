# Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0).
# See the LICENSE file in the project root for the full license text.
# Copyright (C) 2026 arvin, arvinrjb13@gmail.com

from io import StringIO
from django.contrib.auth.models import Group
from django.core.management import call_command
from rest_framework.test import APITestCase
from accounts.models import User


class TestMainUrls(APITestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("create_groups", stdout=StringIO())
        cls.admin_user = User.objects.create_superuser(email="testuser_main_urls@gmail.com", password="test123456")
        cls.admin_user.groups.add(Group.objects.get(name="Admin"))
        cls.normal_user = User.objects.create_user(email="testuser2_main_urls@gmail.com", password="test123456")
        cls.normal_user.groups.add(Group.objects.get(name="Client"))


    def check_urls(
            self, 
            url, 
            admin_user, 
            normal_user,
            contains=None, 
            status_code=200, 
            status_code_normal=200, 
            status_code_admin=200
            ):
        
        self.client.force_login(user=admin_user)
        response = self.client.get(url)

        self.assertEqual(response.status_code, status_code_admin)
        if contains:  
            self.assertContains(response, contains)
        self.client.logout()
        
        self.client.force_login(user=normal_user)
        response = self.client.get(url)

        self.assertEqual(response.status_code, status_code_normal)
        if contains:
            self.assertContains(response, contains)
        self.client.logout()        
        response = self.client.get(url)

        self.assertEqual(response.status_code, status_code)
        if contains:
            self.assertContains(response, contains)


    def test_home_page_all_users(self):
        self.check_urls(
            "/", 
            self.admin_user, 
            self.normal_user, 
            "Monitor Your Systems Easily"
            )
        

    def test_dashboard(self):
        self.check_urls(
            "/dashboard/", 
            self.admin_user, 
            self.normal_user, 
            status_code=302
            )

            
    def test_admin(self):
        self.check_urls(
            "/admin/",
            self.admin_user,
            self.normal_user,
            status_code=302,
            status_code_normal=302,
            status_code_admin=200
        )

    def test_admin_dashboard(self):
          self.check_urls(
              url="/admin-dashboard",
              admin_user=self.admin_user,
              normal_user=self.normal_user,
              status_code_admin=200,
              status_code_normal=403,
              status_code=403
          )
    
