from locust import HttpUser, task, between
import uuid


class GrievAISyntheticUser(HttpUser):
    """
    Reproducible Locust definition simulating synthetic student grievance
    submissions and dashboard polling against an isolated test server.
    """

    wait_time = between(0.2, 0.8)

    def on_start(self):
        email = f"load_{uuid.uuid4().hex[:8]}@example.com"
        self.client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "full_name": "Synthetic Load Student",
                "password": "LoadTestPassword123!",
            },
        )
        res = self.client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "LoadTestPassword123!"},
        )
        token = res.json().get("access_token", "")
        self.headers = {"Authorization": f"Bearer {token}"}

    @task(2)
    def list_own_grievances(self):
        self.client.get("/api/v1/grievances", headers=self.headers)

    @task(1)
    def submit_synthetic_grievance(self):
        self.client.post(
            "/api/v1/grievances",
            json={
                "title": "Synthetic load test complaint",
                "description": "Routine ceiling fan maintenance request during load test",
                "location": "Hostel Block A",
            },
            headers=self.headers,
        )
