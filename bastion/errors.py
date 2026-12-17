class BastionError(Exception):
    """Error esperado cuyo mensaje se muestra tal cual al usuario."""

    def __init__(self, message, code="error"):
        super().__init__(message)
        self.code = code
