from uuid import uuid4

from PySide6.QtCore import QCoreApplication

from desktop_pet.single_instance import SingleInstanceCoordinator


def _application():
    return QCoreApplication.instance() or QCoreApplication([])


def test_second_coordinator_notifies_primary_instance():
    app = _application()
    server_name = f"DesktopPet.test.{uuid4()}"
    primary = SingleInstanceCoordinator(server_name)
    secondary = SingleInstanceCoordinator(server_name)
    activations = []
    primary.activation_requested.connect(lambda: activations.append(True))

    try:
        assert primary.try_acquire() is True
        assert secondary.try_acquire() is False
        assert primary.listen() is True
        assert secondary.notify_existing() is True

        for _ in range(10):
            app.processEvents()
            if activations:
                break

        assert activations == [True]
    finally:
        secondary.close()
        primary.close()
