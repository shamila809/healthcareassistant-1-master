from django.urls import path
from . import views

urlpatterns = [
    path('health', views.health_check, name='health_check'),
    path('consultation/process', views.process_consultation, name='process_consultation'),
    path('consultation/update-knowledge', views.update_knowledge_base, name='update_knowledge_base'),
    path('audio/explain-consultation', views.explain_consultation, name='explain_consultation'),
]
